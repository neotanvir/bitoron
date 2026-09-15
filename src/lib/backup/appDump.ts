import fs from "fs";
import { Prisma, type PrismaClient } from "@prisma/client";
import {
  APPLICATION_SCHEMA,
  DUMP_FORMAT,
  DUMP_FORMAT_VERSION,
  isDataExcluded,
  type BackupManifest,
  type ManifestTable,
} from "./manifest";
import { DumpWriter, buildDataStatement, quoteIdent, type DataColumn } from "./dumpFormat";
import {
  applySnapshotSettings,
  introspectApplicationSchema,
  planSchemaDdl,
  readAppliedMigrations,
  schemaFingerprint,
  sequenceValueStatement,
} from "./schemaIntrospect";
import { prismaTx } from "./sqlClient";
import {
  MANIFEST_FILENAME,
  artifactFileName,
  atomicWriteFileSync,
  backupDirPath,
  backupFilePath,
  commitTempFile,
  ensureSecureDir,
  safeUnlink,
  tempPathFor,
} from "./paths";

/**
 * Creates one application dump + manifest for `backupId` inside
 * `<root>/<backupId>/`. Reads everything inside a single REPEATABLE READ,
 * READ ONLY transaction — every table, row count, sequence value and the
 * migration list come from the same consistent snapshot, and the dump can
 * never write to the database.
 *
 * Nothing is left half-written: the artifact is streamed to a temp file,
 * fsynced and renamed only after the footer is written; the manifest is
 * written atomically afterwards. Any failure removes the temp file and
 * rethrows (the caller records the FAILED stage).
 */

export interface CreateDumpOptions {
  client: PrismaClient;
  root: string;
  backupId: string;
  type: BackupManifest["type"];
  databaseHost: string;
  gitCommit: string;
  appVersion: string;
  models: string[];
  batchSize?: number;
  transactionTimeoutMs?: number;
  now?: () => Date;
}

export interface CreateDumpResult {
  manifest: BackupManifest;
  artifactPath: string;
  manifestPath: string;
}

const DEFAULT_BATCH_SIZE = 500;

export async function createApplicationDump(options: CreateDumpOptions): Promise<CreateDumpResult> {
  const now = options.now ?? (() => new Date());
  const createdAt = now();
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100_000) throw new Error("Invalid dump batch size.");

  ensureSecureDir(options.root);
  const dir = backupDirPath(options.root, options.backupId);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
    throw new Error("Backup directory already exists and is not empty; refusing to overwrite.");
  }
  ensureSecureDir(dir);

  const artifactName = artifactFileName(options.backupId);
  const artifactPath = backupFilePath(options.root, options.backupId, artifactName);
  const manifestPath = backupFilePath(options.root, options.backupId, MANIFEST_FILENAME);
  const tmp = tempPathFor(artifactPath);
  const fd = fs.openSync(tmp, "wx", 0o600);
  const writer = new DumpWriter(fd);
  let fdClosed = false;

  try {
    const snapshot = await options.client.$transaction(
      async (tx) => {
        const sql = prismaTx(tx);
        await sql.exec("SET TRANSACTION READ ONLY");
        await applySnapshotSettings(sql, APPLICATION_SCHEMA);

        const model = await introspectApplicationSchema(sql, APPLICATION_SCHEMA);
        const migrations = await readAppliedMigrations(sql, APPLICATION_SCHEMA);
        const plan = planSchemaDdl(model);

        await writer.header(options.backupId, [
          `Bitoron.bd application database dump (schema "${APPLICATION_SCHEMA}" only).`,
          `Created ${createdAt.toISOString()} · commit ${options.gitCommit} · PostgreSQL ${model.serverVersion}.`,
          "Supabase-managed schemas (auth, storage, realtime, vault, extensions, graphql) are NOT included.",
          "Manual restore into an EMPTY schema: psql --single-transaction -v ON_ERROR_STOP=1 -f <this file>.",
          "Normal restores go through the Backup & Recovery Center (staged, single-transaction swap).",
        ]);
        await writer.statement(
          { kind: "settings" },
          [
            "SET statement_timeout = 0;",
            "SET lock_timeout = 0;",
            "SET client_encoding = 'UTF8';",
            "SET standard_conforming_strings = on;",
            `SET "DateStyle" = 'ISO, YMD';`,
            `SET "IntervalStyle" = 'postgres';`,
            `SET "TimeZone" = 'UTC';`,
            "SET extra_float_digits = 3;",
          ].join("\n"),
        );
        for (const s of plan.beforeData) await writer.statement(s.meta, s.sql);

        const tables: ManifestTable[] = [];
        for (const table of model.tables) {
          const q = quoteIdent(table.name);
          const [{ count }] = await sql.query<{ count: string }>(`SELECT count(*)::text AS count FROM ${q}`);
          const liveRows = Number(count);
          const dataIncluded = !isDataExcluded(table.name);
          const insertable = table.columns.filter((c) => c.generated !== "s");
          const columns: DataColumn[] = insertable.map((c) => ({ name: c.name, type: c.type }));
          let written = 0;

          if (dataIncluded && liveRows > 0) {
            // Deterministic paging inside the snapshot: every row exactly once.
            // (Row order within the artifact is irrelevant to restore.)
            const orderBy =
              table.primaryKeyColumns.length > 0 ? table.primaryKeyColumns.map((c) => `s.${quoteIdent(c)}`).join(", ") : "s.ctid";
            const selectCols = insertable.map((c) => `s.${quoteIdent(c.name)}::text`).join(", ");
            for (let offset = 0; offset < liveRows; offset += batchSize) {
              const [row] = await sql.query<{ batch: string | null }>(
                `SELECT json_agg(x.arr)::text AS batch
                   FROM (SELECT ARRAY[${selectCols}] AS arr FROM ${q} AS s ORDER BY ${orderBy} LIMIT ${Math.trunc(batchSize)} OFFSET ${Math.trunc(offset)}) AS x`,
              );
              const rows = row?.batch ? (JSON.parse(row.batch) as Array<Array<string | null>>) : [];
              if (rows.length === 0) break;
              await writer.statement(
                { kind: "data", table: table.name, rows: rows.length, columns: columns.length },
                buildDataStatement(table.name, columns, rows, { overridingSystemValue: insertable.some((c) => c.identity === "a") }),
              );
              written += rows.length;
            }
            if (written !== liveRows) {
              throw new Error(`Row count changed while dumping ${table.name} (expected ${liveRows}, wrote ${written}).`);
            }
          }
          tables.push({ name: table.name, columns: insertable.length, liveRows, dataRows: written, dataIncluded });
        }

        for (const s of plan.afterData) await writer.statement(s.meta, s.sql);

        for (const seq of model.sequences) {
          const [v] = await sql.query<{ last_value: string; is_called: boolean }>(
            `SELECT last_value::text AS last_value, is_called FROM ${quoteIdent(seq.name)}`,
          );
          const stmt = sequenceValueStatement(seq, v.last_value, v.is_called);
          await writer.statement(stmt.meta, stmt.sql);
        }

        return { model, migrations, tables, fingerprint: schemaFingerprint(model) };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: options.transactionTimeoutMs ?? 30 * 60 * 1000,
        maxWait: 60 * 1000,
      },
    );

    const finished = await writer.finish(options.backupId);
    fs.closeSync(fd);
    fdClosed = true;
    commitTempFile(tmp, artifactPath);

    const { model, migrations, tables, fingerprint } = snapshot;
    const count = (t: string) => model.constraints.filter((c) => c.type === t).length;
    const manifest: BackupManifest = {
      format: DUMP_FORMAT,
      formatVersion: DUMP_FORMAT_VERSION,
      backupId: options.backupId,
      type: options.type,
      createdAt: createdAt.toISOString(),
      completedAt: now().toISOString(),
      gitCommit: options.gitCommit,
      appVersion: options.appVersion,
      database: { host: options.databaseHost, name: model.database, serverVersion: model.serverVersion },
      schema: APPLICATION_SCHEMA,
      artifact: { file: artifactName, sizeBytes: finished.sizeBytes, sha256: finished.sha256 },
      schemaFingerprint: fingerprint,
      migrations: { count: migrations.length, head: migrations.at(-1) ?? null, names: migrations },
      models: [...options.models].sort(),
      tables,
      enums: model.enums.map((e) => e.name),
      sequences: model.sequences.map((s) => s.name),
      constraints: { primaryKey: count("p"), unique: count("u"), check: count("c"), exclusion: count("x"), foreignKey: count("f") },
      indexes: model.indexes.length,
      statementCount: finished.statements,
      totalDataRows: finished.dataRows,
      excludedDataTables: tables.filter((t) => !t.dataIncluded).map((t) => t.name),
      warnings: model.warnings,
    };
    atomicWriteFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    return { manifest, artifactPath, manifestPath };
  } catch (err) {
    writer.abort();
    if (!fdClosed) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }
    safeUnlink(tmp);
    throw err;
  }
}
