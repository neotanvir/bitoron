import fs from "fs";
import { DUMP_FORMAT, DUMP_FORMAT_VERSION, REQUIRED_APPLICATION_TABLES, type BackupManifest, type ManifestTable } from "./manifest";
import { DumpWriter, buildDataStatement } from "./dumpFormat";
import {
  MANIFEST_FILENAME,
  artifactFileName,
  atomicWriteFileSync,
  backupDirPath,
  backupFilePath,
  commitTempFile,
  ensureSecureDir,
  tempPathFor,
} from "./paths";

/**
 * TEST SUPPORT ONLY — writes a small but structurally complete v1 application
 * dump + manifest to disk (no database), with knobs to produce specific
 * corruptions, so verification can be tested behaviourally.
 */

export interface SyntheticOptions {
  /** Leave this table's CREATE TABLE out of the artifact (manifest still lists it). */
  omitTableFromArtifact?: string;
  /** Write N extra User rows into the artifact without updating the manifest. */
  extraUserRowsInArtifact?: number;
  /** Mutate the manifest before it is written. */
  patchManifest?: (m: BackupManifest) => void;
}

const MIGRATIONS = ["20260101000000_init", "20260102000000_second"];

export async function writeSyntheticBackup(root: string, backupId: string, opts: SyntheticOptions = {}) {
  ensureSecureDir(root);
  ensureSecureDir(backupDirPath(root, backupId));
  const artifactPath = backupFilePath(root, backupId, artifactFileName(backupId));
  const manifestPath = backupFilePath(root, backupId, MANIFEST_FILENAME);
  const tmp = tempPathFor(artifactPath);
  const fd = fs.openSync(tmp, "wx", 0o600);
  const writer = new DumpWriter(fd);

  const tableNames = [...REQUIRED_APPLICATION_TABLES, "Session", "BackupRecord"];
  await writer.header(backupId, ["synthetic test dump"]);
  await writer.statement({ kind: "settings" }, "SET statement_timeout = 0;");
  await writer.statement({ kind: "create-type", name: "UserStatus" }, `CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');`);

  for (const t of tableNames) {
    if (t === opts.omitTableFromArtifact) continue;
    const cols = t === "_prisma_migrations" ? `"id" text NOT NULL,\n    "migration_name" text NOT NULL,\n    "finished_at" timestamp with time zone,\n    "rolled_back_at" timestamp with time zone` : `"id" text NOT NULL`;
    await writer.statement({ kind: "create-table", table: t }, `CREATE TABLE "${t}" (\n    ${cols}\n);`);
  }

  const tables: ManifestTable[] = tableNames.map((name) => ({ name, columns: name === "_prisma_migrations" ? 4 : 1, liveRows: 0, dataRows: 0, dataIncluded: name !== "Session" }));
  const userRows = [["u1"], ["u2"]];
  const artifactUserRows = [...userRows, ...Array.from({ length: opts.extraUserRowsInArtifact ?? 0 }, (_, i) => [`x${i}`])];
  await writer.statement({ kind: "data", table: "User", rows: artifactUserRows.length, columns: 1 }, buildDataStatement("User", [{ name: "id", type: "text" }], artifactUserRows));
  tables.find((t) => t.name === "User")!.dataRows = userRows.length;
  tables.find((t) => t.name === "User")!.liveRows = userRows.length;

  const migrationRows = MIGRATIONS.map((m, i) => [`mig${i}`, m, "2026-01-01 00:00:00+00", null]);
  await writer.statement(
    { kind: "data", table: "_prisma_migrations", rows: migrationRows.length, columns: 4 },
    buildDataStatement(
      "_prisma_migrations",
      [
        { name: "id", type: "text" },
        { name: "migration_name", type: "text" },
        { name: "finished_at", type: "timestamp with time zone" },
        { name: "rolled_back_at", type: "timestamp with time zone" },
      ],
      migrationRows,
    ),
  );
  tables.find((t) => t.name === "_prisma_migrations")!.dataRows = migrationRows.length;
  tables.find((t) => t.name === "_prisma_migrations")!.liveRows = migrationRows.length;

  await writer.statement({ kind: "add-constraint", table: "User", name: "User_pkey", constraintType: "p" }, `ALTER TABLE "User" ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);`);
  await writer.statement({ kind: "add-constraint", table: "Product", name: "Product_pkey", constraintType: "p" }, `ALTER TABLE "Product" ADD CONSTRAINT "Product_pkey" PRIMARY KEY (id);`);
  await writer.statement(
    { kind: "add-constraint", table: "Account", name: "Account_userId_fkey", constraintType: "f" },
    `ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY (id) REFERENCES "User"(id);`,
  );
  await writer.statement({ kind: "create-index", table: "Product", name: "Product_x_idx" }, `CREATE INDEX "Product_x_idx" ON "Product" USING btree (id);`);

  const finished = await writer.finish(backupId);
  fs.closeSync(fd);
  commitTempFile(tmp, artifactPath);

  const manifest: BackupManifest = {
    format: DUMP_FORMAT,
    formatVersion: DUMP_FORMAT_VERSION,
    backupId,
    type: "MANUAL",
    createdAt: "2026-09-15T10:00:00.000Z",
    completedAt: "2026-09-15T10:00:01.000Z",
    gitCommit: "abc1234",
    appVersion: "0.1.0",
    database: { host: "localhost", name: "test", serverVersion: "17.6" },
    schema: "public",
    artifact: { file: artifactFileName(backupId), sizeBytes: finished.sizeBytes, sha256: finished.sha256 },
    schemaFingerprint: "synthetic",
    migrations: { count: MIGRATIONS.length, head: MIGRATIONS.at(-1)!, names: MIGRATIONS },
    models: ["User", "Product", "Account"],
    tables,
    enums: ["UserStatus"],
    sequences: [],
    constraints: { primaryKey: 2, unique: 0, check: 0, exclusion: 0, foreignKey: 1 },
    indexes: 1,
    statementCount: finished.statements,
    totalDataRows: userRows.length + migrationRows.length,
    excludedDataTables: ["Session"],
    warnings: [],
  };
  opts.patchManifest?.(manifest);
  atomicWriteFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return { manifest, artifactPath, manifestPath };
}
