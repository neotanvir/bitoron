import fs from "fs";
import {
  DUMP_FORMAT_VERSION,
  REQUIRED_APPLICATION_TABLES,
  isBackupManifest,
  isDataExcluded,
  type BackupManifest,
} from "./manifest";
import { extractDataRows, readDump, type StatementKind } from "./dumpFormat";
import {
  BackupPathError,
  MANIFEST_FILENAME,
  artifactFileName,
  backupDirPath,
  backupFilePath,
  isValidBackupId,
  sha256OfFile,
  statRegularFile,
} from "./paths";

/**
 * Backup verification — the ONLY code that decides whether a backup is
 * VERIFIED or RECOVERABLE.
 *
 *   VERIFIED (integrity):
 *     exact backup id → its own directory (never "latest", never a fallback)
 *     manifest present, parseable, v1, and naming this backup id
 *     artifact present, regular file, non-empty, size == manifest (== DB record)
 *     sha256(artifact) == manifest (== DB record)
 *     gzip stream decodes completely (CRC) and the framing header/footer match
 *
 *   RECOVERABLE (= VERIFIED + structure):
 *     statement/data-row totals re-counted from the artifact match the manifest
 *     every manifest table has its CREATE TABLE and exactly its data rows
 *     (re-parsed from the artifact, widths checked), excluded tables carry none
 *     required Bitoron tables and every Prisma model at dump time are present
 *     enums / constraints / indexes re-counted from the artifact match
 *     applied migrations re-derived from _prisma_migrations rows match
 *     statement phases are in restorable order (DDL → data → constraints → indexes)
 *
 * Live-database row counts are never used as evidence that a backup is valid.
 * A legacy (JSON-only / pre-v1) backup can never pass.
 */

export type CheckStatus = "PASS" | "FAIL";

/** The only check an emergency snapshot of a damaged database may fail (see snapshotConsistent). */
export const APPLICATION_COMPLETENESS_CHECK = "structure: application tables";

/** True when the recorded checks show a faithful snapshot whose only failure is application completeness. */
export function isConsistentSnapshotChecks(checks: unknown): boolean {
  if (!Array.isArray(checks) || checks.length === 0) return false;
  const typed = checks as Array<{ check?: unknown; status?: unknown }>;
  const hasIntegrity = typed.some((c) => c.check === "integrity: sha256" && c.status === "PASS") && typed.some((c) => c.check === "integrity: gzip + framing" && c.status === "PASS");
  const structural = typed.some((c) => c.check === "structure: table rows" && c.status === "PASS");
  return hasIntegrity && structural && typed.every((c) => c.status === "PASS" || c.check === APPLICATION_COMPLETENESS_CHECK);
}

export interface VerificationCheck {
  check: string;
  status: CheckStatus;
  details: string;
}

export interface VerificationResult {
  backupId: string;
  integrityVerified: boolean;
  /**
   * Integrity + every structural consistency check EXCEPT application
   * completeness: the artifact is a faithful, restorable snapshot of exactly
   * what existed. Used for emergency (pre-restore) backups of a damaged
   * database, which by definition may be missing application tables.
   */
  snapshotConsistent: boolean;
  recoverable: boolean;
  checks: VerificationCheck[];
  manifest: BackupManifest | null;
  stats: { statements: number; dataRows: number; tables: number } | null;
}

export interface ExpectedArtifact {
  sha256?: string | null;
  artifactSizeBytes?: number | null;
}

const PHASE: Record<StatementKind, number> = {
  settings: 0,
  "create-type": 1,
  "create-sequence": 2,
  "create-table": 3,
  "sequence-owned-by": 4,
  data: 5,
  "add-constraint": 6,
  "create-index": 7,
  "enable-rls": 8,
  "sequence-value": 9,
};

function parseInsertColumns(sql: string): string[] {
  const m = sql.match(/^INSERT INTO "(?:[^"]|"")+" \(((?:"(?:[^"]|"")+"(?:, )?)+)\)/);
  if (!m) return [];
  return Array.from(m[1].matchAll(/"((?:[^"]|"")+)"/g)).map((x) => x[1].replace(/""/g, '"'));
}

export async function verifyBackup(params: {
  root: string;
  backupId: string;
  expected?: ExpectedArtifact;
}): Promise<VerificationResult> {
  const checks: VerificationCheck[] = [];
  const pass = (check: string, details: string) => checks.push({ check, status: "PASS", details });
  const fail = (check: string, details: string) => checks.push({ check, status: "FAIL", details });
  const result = (manifest: BackupManifest | null, stats: VerificationResult["stats"], structural: boolean): VerificationResult => {
    const integrityVerified = checks.filter((c) => c.check.startsWith("integrity:")).every((c) => c.status === "PASS") && !!manifest;
    const allPass = checks.every((c) => c.status === "PASS");
    const consistent = checks.filter((c) => c.check !== APPLICATION_COMPLETENESS_CHECK).every((c) => c.status === "PASS");
    return {
      backupId: params.backupId,
      integrityVerified,
      snapshotConsistent: integrityVerified && structural && consistent,
      recoverable: integrityVerified && structural && allPass,
      checks,
      manifest,
      stats,
    };
  };

  if (!isValidBackupId(params.backupId)) {
    fail("integrity: backup id", "Not a v1 backup id — legacy or invalid backups are never recoverable.");
    return result(null, null, false);
  }
  pass("integrity: backup id", params.backupId);

  let dir: string;
  let manifestPath: string;
  let artifactPath: string;
  try {
    dir = backupDirPath(params.root, params.backupId);
    manifestPath = backupFilePath(params.root, params.backupId, MANIFEST_FILENAME);
    artifactPath = backupFilePath(params.root, params.backupId, artifactFileName(params.backupId));
  } catch (err) {
    fail("integrity: path confinement", err instanceof BackupPathError ? err.message : "Path resolution failed.");
    return result(null, null, false);
  }

  if (!fs.existsSync(dir)) {
    fail("integrity: backup directory", "The requested backup's directory does not exist. No other backup is substituted.");
    return result(null, null, false);
  }
  pass("integrity: backup directory", "present");

  // Manifest
  let manifest: BackupManifest | null = null;
  try {
    const st = statRegularFile(manifestPath);
    if (!st) {
      fail("integrity: manifest", `${MANIFEST_FILENAME} missing.`);
      return result(null, null, false);
    }
    const parsed: unknown = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (!isBackupManifest(parsed)) {
      fail("integrity: manifest", "Manifest is not a Bitoron application-dump manifest.");
      return result(null, null, false);
    }
    manifest = parsed;
  } catch (err) {
    fail("integrity: manifest", err instanceof BackupPathError ? err.message : "Manifest unreadable or invalid JSON.");
    return result(null, null, false);
  }
  if (manifest.formatVersion !== DUMP_FORMAT_VERSION) {
    fail("integrity: manifest", `Unsupported format version ${manifest.formatVersion}.`);
    return result(manifest, null, false);
  }
  if (manifest.backupId !== params.backupId) {
    fail("integrity: manifest identity", "Manifest belongs to a different backup.");
    return result(manifest, null, false);
  }
  pass("integrity: manifest", `v${manifest.formatVersion}, ${manifest.tables.length} tables`);

  const expectedName = artifactFileName(params.backupId);
  if (manifest.artifact.file !== expectedName) {
    fail("integrity: artifact name", "Manifest artifact name does not match this backup.");
    return result(manifest, null, false);
  }

  // Artifact presence + size
  let size = 0;
  try {
    const st = statRegularFile(artifactPath);
    if (!st) {
      fail("integrity: SQL artifact", "SQL dump artifact missing — backup is NOT recoverable.");
      return result(manifest, null, false);
    }
    size = st.size;
  } catch (err) {
    fail("integrity: SQL artifact", err instanceof BackupPathError ? err.message : "Artifact unreadable.");
    return result(manifest, null, false);
  }
  if (size <= 0) {
    fail("integrity: SQL artifact", "SQL dump artifact is empty.");
    return result(manifest, null, false);
  }
  if (size !== manifest.artifact.sizeBytes || (params.expected?.artifactSizeBytes != null && size !== params.expected.artifactSizeBytes)) {
    fail("integrity: artifact size", `Size ${size} bytes does not match the recorded size.`);
    return result(manifest, null, false);
  }
  pass("integrity: SQL artifact", `${size} bytes`);

  // Checksum
  const sha = await sha256OfFile(artifactPath);
  if (sha !== manifest.artifact.sha256 || (params.expected?.sha256 && sha !== params.expected.sha256)) {
    fail("integrity: sha256", "SHA-256 of the artifact does not match the recorded checksum.");
    return result(manifest, null, false);
  }
  pass("integrity: sha256", "matches manifest" + (params.expected?.sha256 ? " and database record" : ""));

  // Full decode + structural re-count from the artifact itself
  const tablesCreated = new Set<string>();
  const dataRowsByTable = new Map<string, number>();
  const enumsCreated = new Set<string>();
  const constraintCounts = { p: 0, u: 0, c: 0, x: 0, f: 0 } as Record<string, number>;
  let indexCount = 0;
  let lastPhase = -1;
  let seenFk = false;
  const structureProblems: string[] = [];
  const migrationNames: string[] = [];
  let dataRowsTotal = 0;

  try {
    const read = await readDump(artifactPath, (stmt) => {
      const phase = PHASE[stmt.meta.kind];
      if (phase < lastPhase) structureProblems.push(`statement ${stmt.meta.kind} out of restorable order`);
      lastPhase = Math.max(lastPhase, phase);
      switch (stmt.meta.kind) {
        case "create-table":
          if (stmt.meta.table) tablesCreated.add(stmt.meta.table);
          break;
        case "create-type":
          if (stmt.meta.name) enumsCreated.add(stmt.meta.name);
          break;
        case "add-constraint": {
          const t = stmt.meta.constraintType ?? "";
          if (!(t in constraintCounts)) structureProblems.push("unknown constraint type");
          else constraintCounts[t]++;
          if (t === "f") seenFk = true;
          else if (seenFk) structureProblems.push("non-foreign-key constraint after foreign keys");
          break;
        }
        case "create-index":
          indexCount++;
          break;
        case "data": {
          const table = stmt.meta.table ?? "";
          if (!tablesCreated.has(table)) structureProblems.push(`data for ${table} before its CREATE TABLE`);
          const rows = extractDataRows(stmt.sql);
          if (!Array.isArray(rows)) {
            structureProblems.push(`data literal for ${table} is not an array`);
            break;
          }
          const cols = parseInsertColumns(stmt.sql);
          if (cols.length !== stmt.meta.columns || rows.length !== stmt.meta.rows) {
            structureProblems.push(`data statement metadata for ${table} does not match its content`);
          }
          for (const r of rows) {
            if (!Array.isArray(r) || r.length !== cols.length || !r.every((v) => v === null || typeof v === "string")) {
              structureProblems.push(`malformed row in ${table}`);
              break;
            }
          }
          if (table === "_prisma_migrations") {
            const nameIdx = cols.indexOf("migration_name");
            const finishedIdx = cols.indexOf("finished_at");
            const rolledIdx = cols.indexOf("rolled_back_at");
            if (nameIdx < 0 || finishedIdx < 0 || rolledIdx < 0) {
              structureProblems.push("_prisma_migrations data lacks required columns");
              break;
            }
            for (const r of rows as Array<Array<string | null>>) {
              if (r[finishedIdx] !== null && r[rolledIdx] === null && typeof r[nameIdx] === "string") {
                migrationNames.push(r[nameIdx] as string);
              }
            }
          }
          dataRowsByTable.set(table, (dataRowsByTable.get(table) ?? 0) + rows.length);
          dataRowsTotal += rows.length;
          break;
        }
        default:
          break;
      }
    });
    if (read.header.backupId !== params.backupId) {
      fail("integrity: gzip + framing", "Artifact header names a different backup.");
      return result(manifest, null, false);
    }
    pass("integrity: gzip + framing", `${read.statements} statements, header/footer intact`);

    const stats = { statements: read.statements, dataRows: dataRowsTotal, tables: tablesCreated.size };

    // ---- structural checks ----
    if (read.footer.statements !== manifest.statementCount || read.footer.dataRows !== manifest.totalDataRows || dataRowsTotal !== manifest.totalDataRows) {
      fail("structure: totals", "Statement/data-row totals in the artifact do not match the manifest.");
    } else {
      pass("structure: totals", `${read.statements} statements, ${dataRowsTotal} data rows`);
    }

    const manifestTableNames = new Set(manifest.tables.map((t) => t.name));
    const missingTables = manifest.tables.filter((t) => !tablesCreated.has(t.name)).map((t) => t.name);
    const extraTables = Array.from(tablesCreated).filter((t) => !manifestTableNames.has(t));
    const rowMismatch = manifest.tables
      .filter((t) => (dataRowsByTable.get(t.name) ?? 0) !== t.dataRows || (!t.dataIncluded && t.dataRows !== 0) || (isDataExcluded(t.name) && t.dataIncluded))
      .map((t) => t.name);
    if (missingTables.length || extraTables.length) {
      fail("structure: tables", `missing: ${missingTables.join(", ") || "none"}; unexpected: ${extraTables.join(", ") || "none"}`);
    } else {
      pass("structure: tables", `${tablesCreated.size} tables`);
    }
    if (rowMismatch.length) fail("structure: table rows", `row counts differ from manifest for: ${rowMismatch.join(", ")}`);
    else pass("structure: table rows", "every table's data rows re-counted from the artifact match the manifest");

    const missingRequired = REQUIRED_APPLICATION_TABLES.filter((t) => !tablesCreated.has(t));
    const missingModels = manifest.models.filter((m) => !tablesCreated.has(m));
    if (missingRequired.length || missingModels.length || manifest.models.length === 0) {
      fail(APPLICATION_COMPLETENESS_CHECK, `missing required: ${missingRequired.join(", ") || "none"}; missing models: ${missingModels.join(", ") || (manifest.models.length === 0 ? "model list empty" : "none")}`);
    } else {
      pass(APPLICATION_COMPLETENESS_CHECK, `${REQUIRED_APPLICATION_TABLES.length} required tables and ${manifest.models.length} models present`);
    }

    const enumMismatch = manifest.enums.length !== enumsCreated.size || manifest.enums.some((e) => !enumsCreated.has(e));
    if (enumMismatch) fail("structure: enums", "Enum types in the artifact do not match the manifest.");
    else pass("structure: enums", `${enumsCreated.size} enum types`);

    const c = manifest.constraints;
    if (constraintCounts.p !== c.primaryKey || constraintCounts.u !== c.unique || constraintCounts.c !== c.check || constraintCounts.x !== c.exclusion || constraintCounts.f !== c.foreignKey) {
      fail("structure: constraints", "Constraint counts in the artifact do not match the manifest.");
    } else {
      pass("structure: constraints", `PK ${c.primaryKey}, FK ${c.foreignKey}, unique ${c.unique}, check ${c.check}`);
    }
    if (indexCount !== manifest.indexes) fail("structure: indexes", "Index count in the artifact does not match the manifest.");
    else pass("structure: indexes", `${indexCount} indexes`);

    const sortedNames = [...migrationNames].sort();
    const sameMigrations =
      sortedNames.length > 0 &&
      sortedNames.length === manifest.migrations.count &&
      JSON.stringify(sortedNames) === JSON.stringify([...manifest.migrations.names].sort());
    if (!sameMigrations) fail("structure: migrations", "Applied migrations in the artifact do not match the manifest (or none present).");
    else pass("structure: migrations", `${sortedNames.length} applied migrations, head ${manifest.migrations.head}`);

    if (structureProblems.length) fail("structure: statement order & rows", Array.from(new Set(structureProblems)).slice(0, 5).join("; "));
    else pass("structure: statement order & rows", "restorable order; all rows well-formed");

    return result(manifest, stats, true);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    fail("integrity: gzip + framing", `Artifact could not be fully decoded: ${message.slice(0, 200)}`);
    return result(manifest, null, false);
  }
}
