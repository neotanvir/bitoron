import crypto from "crypto";
import type { PrismaClient } from "@prisma/client";
import { APPLICATION_SCHEMA, BOOKKEEPING_ENUMS, BOOKKEEPING_TABLES, type BackupManifest } from "./manifest";
import { quoteIdent, readDump, type StatementMeta } from "./dumpFormat";
import { IntentionalRollback, prismaTx, type SqlTx } from "./sqlClient";

/**
 * Restore engine for Bitoron application dumps. Two operations share one
 * loader:
 *
 *  restoreTrial()       — loads the dump into a throw-away schema inside a
 *                         transaction, validates it, then ROLLS BACK. Proves a
 *                         backup restores without touching application data.
 *
 *  restoreApplication() — ONE PostgreSQL transaction:
 *     1. load the dump into an isolated staging schema and validate it
 *        (live tables untouched so far)
 *     2. LOCK the live application tables, DROP them (RESTRICT — any foreign
 *        dependency aborts the whole transaction), ALTER ... SET SCHEMA the
 *        staged enums/sequences/tables into public, re-apply the live table
 *        grants, drop the empty staging schema
 *     3. write the commit marker onto the RestoreRequest row
 *     4. COMMIT
 *   PostgreSQL DDL is transactional, so any failure at any step — including a
 *   crash or lost connection before COMMIT — rolls back to exactly the
 *   pre-restore state. The commit marker lives in the same transaction, so
 *   "restoreCommittedAt is set" ⇔ "the restore committed".
 *
 * Scope: only the application schema (public). Supabase-managed schemas are
 * never read, dropped or written. Bookkeeping tables (BackupRecord,
 * RestoreRequest, BackupJobLock) and their enums are kept live, never
 * replaced. The live schema version must match the backup (enforced by the
 * caller's preconditions via manifest migrations).
 */

export class RestoreValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(`Staged restore failed validation: ${problems.join("; ")}`);
    this.name = "RestoreValidationError";
  }
}

export interface LoadStats {
  statements: number;
  tables: string[];
  dataRows: Map<string, number>;
  constraintsByType: Record<string, number>;
  indexes: number;
  enums: string[];
  standaloneSequences: string[];
}

export interface RestoreHooks {
  /** Test-only fault injection point, called at named stages inside the transaction. */
  onStage?: (stage: "staged" | "validated" | "dropped" | "moved" | "marked") => Promise<void> | void;
}

function randomSchemaName(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

async function applyRestoreSettings(sql: SqlTx, searchSchema: string): Promise<void> {
  await sql.exec(`SET LOCAL search_path TO ${quoteIdent(searchSchema)}`);
  await sql.exec(`SET LOCAL statement_timeout TO 0`);
  await sql.exec(`SET LOCAL lock_timeout TO '60s'`);
  await sql.exec(`SET LOCAL "DateStyle" TO 'ISO, YMD'`);
  await sql.exec(`SET LOCAL "IntervalStyle" TO 'postgres'`);
  await sql.exec(`SET LOCAL "TimeZone" TO 'UTC'`);
  await sql.exec(`SET LOCAL extra_float_digits TO 3`);
}

/** Executes the dump's statements into the schema currently first on search_path. */
export async function loadDump(
  sql: SqlTx,
  artifactPath: string,
  skip: { tables: Set<string>; enums: Set<string> },
): Promise<LoadStats> {
  const stats: LoadStats = {
    statements: 0,
    tables: [],
    dataRows: new Map(),
    constraintsByType: { p: 0, u: 0, c: 0, x: 0, f: 0 },
    indexes: 0,
    enums: [],
    standaloneSequences: [],
  };
  const skipped = (meta: StatementMeta) =>
    (meta.table !== undefined && skip.tables.has(meta.table)) || (meta.kind === "create-type" && meta.name !== undefined && skip.enums.has(meta.name));

  await readDump(artifactPath, async (stmt) => {
    if (stmt.meta.kind === "settings" || skipped(stmt.meta)) return;
    await sql.exec(stmt.sql);
    stats.statements++;
    switch (stmt.meta.kind) {
      case "create-table":
        stats.tables.push(stmt.meta.table!);
        break;
      case "data":
        stats.dataRows.set(stmt.meta.table!, (stats.dataRows.get(stmt.meta.table!) ?? 0) + (stmt.meta.rows ?? 0));
        break;
      case "add-constraint":
        stats.constraintsByType[stmt.meta.constraintType ?? "?"] = (stats.constraintsByType[stmt.meta.constraintType ?? "?"] ?? 0) + 1;
        break;
      case "create-index":
        stats.indexes++;
        break;
      case "create-type":
        stats.enums.push(stmt.meta.name!);
        break;
      case "create-sequence":
        stats.standaloneSequences.push(stmt.meta.name!);
        break;
      default:
        break;
    }
  });
  return stats;
}

/** Validates what was loaded into `schema` against the manifest and the executed statement counts. */
export async function validateLoadedSchema(
  sql: SqlTx,
  schema: string,
  manifest: BackupManifest,
  stats: LoadStats,
  skipTables: Set<string>,
): Promise<string[]> {
  const problems: string[] = [];
  const expectedTables = manifest.tables.filter((t) => !skipTables.has(t.name));

  const tables = await sql.query<{ name: string }>(
    `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r'`,
    schema,
  );
  const present = new Set(tables.map((t) => t.name));
  for (const t of expectedTables) if (!present.has(t.name)) problems.push(`table ${t.name} missing after load`);
  if (present.size !== expectedTables.length) problems.push(`expected ${expectedTables.length} tables, found ${present.size}`);

  for (const t of expectedTables) {
    if (!present.has(t.name)) continue;
    const [{ count }] = await sql.query<{ count: string }>(`SELECT count(*)::text AS count FROM ${quoteIdent(schema)}.${quoteIdent(t.name)}`);
    if (Number(count) !== t.dataRows) problems.push(`table ${t.name}: ${count} rows loaded, manifest says ${t.dataRows}`);
  }

  const constraints = await sql.query<{ type: string; count: number }>(
    `SELECT con.contype::text AS type, count(*)::int AS count FROM pg_constraint con
       JOIN pg_class c ON c.oid = con.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND con.contype IN ('p','u','c','x','f') GROUP BY con.contype`,
    schema,
  );
  for (const type of ["p", "u", "c", "x", "f"]) {
    const actual = constraints.find((c) => c.type === type)?.count ?? 0;
    if (actual !== (stats.constraintsByType[type] ?? 0)) problems.push(`constraint type ${type}: ${actual} present, ${stats.constraintsByType[type] ?? 0} executed`);
  }

  const [{ count: indexCount }] = await sql.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND NOT EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid AND con.contype IN ('p','u','x'))`,
    schema,
  );
  if (indexCount !== stats.indexes) problems.push(`indexes: ${indexCount} present, ${stats.indexes} executed`);

  const enums = await sql.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = $1 AND t.typtype = 'e'`,
    schema,
  );
  if ((enums[0]?.count ?? 0) !== stats.enums.length) problems.push(`enums: ${enums[0]?.count ?? 0} present, ${stats.enums.length} executed`);

  const migrations = expectedTables.some((t) => t.name === "_prisma_migrations")
    ? await sql.query<{ name: string }>(
        `SELECT migration_name AS name FROM ${quoteIdent(schema)}."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`,
      )
    : [];
  if (JSON.stringify(migrations.map((m) => m.name)) !== JSON.stringify([...manifest.migrations.names].sort())) {
    problems.push("applied migrations after load do not match the manifest");
  }
  return problems;
}

export interface TrialReport {
  ok: boolean;
  schema: string;
  statements: number;
  tables: number;
  dataRows: number;
  problems: string[];
  durationMs: number;
}

/** Rolled-back trial load into an isolated schema. Never modifies application data. */
export async function restoreTrial(params: {
  client: PrismaClient;
  artifactPath: string;
  manifest: BackupManifest;
  transactionTimeoutMs?: number;
}): Promise<TrialReport> {
  const started = Date.now();
  const schema = randomSchemaName("bitoron_restore_trial");
  try {
    await params.client.$transaction(
      async (tx) => {
        const sql = prismaTx(tx);
        await sql.exec(`CREATE SCHEMA ${quoteIdent(schema)}`);
        await applyRestoreSettings(sql, schema);
        const stats = await loadDump(sql, params.artifactPath, { tables: new Set(), enums: new Set() });
        const problems = await validateLoadedSchema(sql, schema, params.manifest, stats, new Set());
        const dataRows = Array.from(stats.dataRows.values()).reduce((a, b) => a + b, 0);
        throw new IntentionalRollback<TrialReport>({
          ok: problems.length === 0,
          schema,
          statements: stats.statements,
          tables: stats.tables.length,
          dataRows,
          problems,
          durationMs: Date.now() - started,
        });
      },
      { timeout: params.transactionTimeoutMs ?? 30 * 60 * 1000, maxWait: 60 * 1000 },
    );
  } catch (err) {
    if (err instanceof IntentionalRollback) return err.result as TrialReport;
    return {
      ok: false,
      schema,
      statements: 0,
      tables: 0,
      dataRows: 0,
      problems: [err instanceof Error ? err.message.slice(0, 500) : String(err)],
      durationMs: Date.now() - started,
    };
  }
  return { ok: false, schema, statements: 0, tables: 0, dataRows: 0, problems: ["trial transaction did not roll back as expected"], durationMs: Date.now() - started };
}

export interface ApplicationRestoreResult {
  committed: true;
  stageSchema: string;
  droppedTables: number;
  restoredTables: number;
  dataRows: number;
  keptBookkeepingTables: string[];
  durationMs: number;
}

/**
 * Atomic application-schema restore (see file header). Throws on any failure;
 * a throw means PostgreSQL rolled the transaction back (unless the error came
 * from COMMIT itself — callers resolve that by reading restoreCommittedAt).
 */
export async function restoreApplication(params: {
  client: PrismaClient;
  artifactPath: string;
  manifest: BackupManifest;
  requestId: string;
  hooks?: RestoreHooks;
  transactionTimeoutMs?: number;
}): Promise<ApplicationRestoreResult> {
  const started = Date.now();
  const stage = randomSchemaName("bitoron_restore_stage");
  const pub = APPLICATION_SCHEMA;

  return params.client.$transaction(
    async (tx) => {
      const sql = prismaTx(tx);

      const liveBookkeeping = (
        await sql.query<{ name: string }>(
          `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = $1 AND c.relkind = 'r' AND c.relname = ANY($2::text[])`,
          pub,
          [...BOOKKEEPING_TABLES],
        )
      ).map((r) => r.name);
      if (!liveBookkeeping.includes("RestoreRequest")) {
        throw new Error("Live RestoreRequest table not found — the Center can only restore into an initialized application schema.");
      }
      const skipTables = new Set(liveBookkeeping);
      const skipEnums = new Set(BOOKKEEPING_ENUMS);

      const published = await sql.query<{ name: string }>(
        `SELECT tablename AS name FROM pg_publication_tables WHERE schemaname = $1 AND NOT (tablename = ANY($2::text[]))`,
        pub,
        [...skipTables],
      );
      if (published.length > 0) {
        throw new Error(`Application tables are members of a logical replication publication (${published.map((p) => p.name).join(", ")}); refusing to restore.`);
      }

      // 1. Stage
      await sql.exec(`CREATE SCHEMA ${quoteIdent(stage)}`);
      await applyRestoreSettings(sql, stage);
      const stats = await loadDump(sql, params.artifactPath, { tables: skipTables, enums: skipEnums });
      await params.hooks?.onStage?.("staged");
      const problems = await validateLoadedSchema(sql, stage, params.manifest, stats, skipTables);
      if (problems.length > 0) throw new RestoreValidationError(problems);
      await params.hooks?.onStage?.("validated");

      // 2. Capture live objects + grants, then lock and drop them.
      const liveTables = (
        await sql.query<{ name: string }>(
          `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = $1 AND c.relkind = 'r' AND NOT (c.relname = ANY($2::text[])) ORDER BY c.relname`,
          pub,
          [...skipTables],
        )
      ).map((r) => r.name);
      const liveEnums = (
        await sql.query<{ name: string }>(
          `SELECT t.typname AS name FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
            WHERE n.nspname = $1 AND t.typtype = 'e' AND NOT (t.typname = ANY($2::text[])) ORDER BY t.typname`,
          pub,
          [...skipEnums],
        )
      ).map((r) => r.name);
      const liveStandaloneSequences = (
        await sql.query<{ name: string }>(
          `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = $1 AND c.relkind = 'S'
              AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype IN ('a','i'))
            ORDER BY c.relname`,
          pub,
        )
      ).map((r) => r.name);
      const grants = await sql.query<{ table: string; grantee: string; privilege: string; grantable: boolean }>(
        `SELECT c.relname AS "table",
                CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(r.rolname) END AS grantee,
                a.privilege_type AS privilege, a.is_grantable AS grantable
           FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace
           CROSS JOIN LATERAL aclexplode(c.relacl) a
           LEFT JOIN pg_roles r ON r.oid = a.grantee
          WHERE n.nspname = $1 AND c.relkind = 'r' AND c.relacl IS NOT NULL AND a.grantee <> c.relowner
            AND NOT (c.relname = ANY($2::text[]))`,
        pub,
        [...skipTables],
      );

      // Never drop live data the backup cannot put back: every live application table (and standalone
      // sequence) must exist in the backup. Tables missing from the live database are fine — that is
      // the damage a restore repairs. Refusing here happens before any LOCK/DROP, so nothing changes.
      const backupTables = new Set(params.manifest.tables.map((t) => t.name));
      const notInBackup = [
        ...liveTables.filter((t) => !backupTables.has(t)).map((t) => `live table "${t}" is not in the backup`),
        ...liveStandaloneSequences.filter((s) => !stats.standaloneSequences.includes(s)).map((s) => `live sequence "${s}" is not in the backup`),
      ];
      if (notInBackup.length > 0) {
        throw new RestoreValidationError([...notInBackup, "restoring would permanently drop it; resolve it manually before restoring"]);
      }

      if (liveTables.length > 0) {
        const list = liveTables.map((t) => `${quoteIdent(pub)}.${quoteIdent(t)}`).join(", ");
        await sql.exec(`LOCK TABLE ${list} IN ACCESS EXCLUSIVE MODE`);
        await sql.exec(`DROP TABLE ${list}`);
      }
      if (liveStandaloneSequences.length > 0) {
        await sql.exec(`DROP SEQUENCE ${liveStandaloneSequences.map((s) => `${quoteIdent(pub)}.${quoteIdent(s)}`).join(", ")}`);
      }
      if (liveEnums.length > 0) {
        await sql.exec(`DROP TYPE ${liveEnums.map((e) => `${quoteIdent(pub)}.${quoteIdent(e)}`).join(", ")}`);
      }
      await params.hooks?.onStage?.("dropped");

      // 3. Move staged objects into public.
      for (const e of stats.enums) await sql.exec(`ALTER TYPE ${quoteIdent(stage)}.${quoteIdent(e)} SET SCHEMA ${quoteIdent(pub)}`);
      for (const s of stats.standaloneSequences) {
        const owned = await sql.query<{ owned: boolean }>(
          `SELECT EXISTS (SELECT 1 FROM pg_depend d JOIN pg_class c ON c.oid = d.objid JOIN pg_namespace n ON n.oid = c.relnamespace
                           WHERE n.nspname = $1 AND c.relname = $2 AND d.classid = 'pg_class'::regclass AND d.deptype IN ('a','i')) AS owned`,
          stage,
          s,
        );
        if (!owned[0]?.owned) await sql.exec(`ALTER SEQUENCE ${quoteIdent(stage)}.${quoteIdent(s)} SET SCHEMA ${quoteIdent(pub)}`);
      }
      for (const t of stats.tables) await sql.exec(`ALTER TABLE ${quoteIdent(stage)}.${quoteIdent(t)} SET SCHEMA ${quoteIdent(pub)}`);

      const [{ leftovers }] = await sql.query<{ leftovers: number }>(
        `SELECT ((SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1)
               + (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = $1 AND t.typtype <> 'b'))::int AS leftovers`,
        stage,
      );
      if (leftovers !== 0) throw new Error(`Staging schema not empty after move (${leftovers} objects); aborting.`);
      await sql.exec(`DROP SCHEMA ${quoteIdent(stage)}`);

      const restoredSet = new Set(stats.tables);
      for (const g of grants) {
        if (!restoredSet.has(g.table)) continue;
        if (!/^[A-Z ]+$/.test(g.privilege)) continue;
        await sql.exec(
          `GRANT ${g.privilege} ON TABLE ${quoteIdent(pub)}.${quoteIdent(g.table)} TO ${g.grantee}${g.grantable ? " WITH GRANT OPTION" : ""}`,
        );
      }
      // Exact row counts of the swapped-in tables, still inside the transaction (race-free: the
      // live tables were ACCESS EXCLUSIVE locked and the new ones are invisible until COMMIT).
      const countProblems: string[] = [];
      for (const t of stats.tables) {
        const expected = params.manifest.tables.find((m) => m.name === t)?.dataRows;
        const [{ count }] = await sql.query<{ count: string }>(`SELECT count(*)::text AS count FROM ${quoteIdent(pub)}.${quoteIdent(t)}`);
        if (expected === undefined || Number(count) !== expected) countProblems.push(`${t}: ${count} rows after swap, backup has ${expected ?? "no entry"}`);
      }
      if (countProblems.length > 0) throw new RestoreValidationError(countProblems);
      await params.hooks?.onStage?.("moved");

      // 4. Commit marker, inside the same transaction and as its last statement before COMMIT.
      // clock_timestamp(), not now(): now() is frozen at the transaction's START, which would date
      // the commit to before the (possibly minutes-long) load and swap.
      const marked = await sql.exec(
        `UPDATE ${quoteIdent(pub)}."RestoreRequest"
            SET "status" = 'POST_CHECKS', "restoreCommittedAt" = clock_timestamp(), "updatedAt" = clock_timestamp()
          WHERE "id" = $1 AND "status" = 'RESTORING'`,
        params.requestId,
      );
      if (marked !== 1) throw new Error("Restore request is no longer in RESTORING state; aborting before commit.");
      await params.hooks?.onStage?.("marked");

      return {
        committed: true as const,
        stageSchema: stage,
        droppedTables: liveTables.length,
        restoredTables: stats.tables.length,
        dataRows: Array.from(stats.dataRows.values()).reduce((a, b) => a + b, 0),
        keptBookkeepingTables: liveBookkeeping,
        durationMs: Date.now() - started,
      };
    },
    { timeout: params.transactionTimeoutMs ?? 30 * 60 * 1000, maxWait: 60 * 1000 },
  );
}
