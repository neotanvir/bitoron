/**
 * Bitoron application-dump manifest (format v1) and the fixed policy lists
 * shared by the dumper, verifier and restorer. Pure module — no fs, no DB —
 * so it is safe to import from tests, scripts and the Next.js server bundle.
 *
 * The manifest is METADATA ONLY. It never contains table rows, password
 * hashes, session tokens, connection strings or credentials.
 */

export const DUMP_FORMAT = "bitoron-app-dump";
export const DUMP_FORMAT_VERSION = 1;
/** The only schema the application dump covers. Supabase-managed schemas (auth, storage, realtime, vault, graphql, extensions, ...) are never dumped or restored. */
export const APPLICATION_SCHEMA = "public";

/**
 * Tables whose DATA is intentionally excluded (schema is still dumped).
 * They hold ephemeral authentication state; restoring stale sessions or
 * verification tokens would resurrect revoked credentials. Every user signs
 * in again after a restore — documented in PRODUCTION_BACKUP_RECOVERY.md.
 */
export const EPHEMERAL_DATA_TABLES: readonly string[] = ["Session", "Verification", "VerificationToken", "RateLimit"];

/**
 * Backup/restore bookkeeping. Their data describes backups and restores that
 * exist NOW, so a restore keeps the live rows instead of rolling them back.
 * RestoreRequest/BackupJobLock data is also excluded from dumps (contains
 * authorization state / transient locks).
 */
export const BOOKKEEPING_TABLES: readonly string[] = ["BackupRecord", "RestoreRequest", "BackupJobLock"];
export const BOOKKEEPING_DATA_EXCLUDED: readonly string[] = ["RestoreRequest", "BackupJobLock"];
/** Enum types used only by bookkeeping tables — kept live on restore alongside those tables. */
export const BOOKKEEPING_ENUMS: readonly string[] = ["BackupType", "BackupStatus", "RestoreStatus", "OffsiteStatus"];

/**
 * Core tables that must be present in any recoverable Bitoron dump. A dump
 * missing one of these is structurally incomplete regardless of what its
 * manifest claims.
 */
export const REQUIRED_APPLICATION_TABLES: readonly string[] = [
  "_prisma_migrations",
  "User",
  "Account",
  "Role",
  "Permission",
  "UserRole",
  "RolePermission",
  "Category",
  "Brand",
  "Product",
  "ProductImage",
  "ProductVariant",
  "Inventory",
  "Order",
  "OrderItem",
  "Reseller",
  "Wallet",
  "WalletTransaction",
  "SystemSetting",
];

export function isDataExcluded(table: string): boolean {
  return EPHEMERAL_DATA_TABLES.includes(table) || BOOKKEEPING_DATA_EXCLUDED.includes(table);
}

export interface ManifestTable {
  name: string;
  columns: number;
  /** Exact row count in the snapshot at dump time (informational for excluded tables). */
  liveRows: number;
  /** Rows actually written into the artifact (0 when data is excluded). */
  dataRows: number;
  dataIncluded: boolean;
}

export interface BackupManifest {
  format: typeof DUMP_FORMAT;
  formatVersion: number;
  backupId: string;
  type: "MANUAL" | "SCHEDULED" | "PRE_RESTORE";
  createdAt: string;
  completedAt: string;
  gitCommit: string;
  appVersion: string;
  database: {
    /** Host name only — never a URL, user or password. */
    host: string;
    name: string;
    serverVersion: string;
  };
  schema: typeof APPLICATION_SCHEMA;
  artifact: {
    file: string;
    sizeBytes: number;
    sha256: string;
  };
  schemaFingerprint: string;
  migrations: {
    count: number;
    head: string | null;
    names: string[];
  };
  /** Prisma model names known to the application when the dump was taken — every one must be present as a table. */
  models: string[];
  tables: ManifestTable[];
  enums: string[];
  sequences: string[];
  constraints: {
    primaryKey: number;
    unique: number;
    check: number;
    exclusion: number;
    foreignKey: number;
  };
  indexes: number;
  statementCount: number;
  totalDataRows: number;
  excludedDataTables: string[];
  /** Objects present in the schema that the application dump does not carry (e.g. views/functions). Informational. */
  warnings: string[];
}

export function isBackupManifest(value: unknown): value is BackupManifest {
  if (!value || typeof value !== "object") return false;
  const m = value as Partial<BackupManifest>;
  return (
    m.format === DUMP_FORMAT &&
    typeof m.formatVersion === "number" &&
    typeof m.backupId === "string" &&
    !!m.artifact &&
    typeof m.artifact.file === "string" &&
    typeof m.artifact.sha256 === "string" &&
    typeof m.artifact.sizeBytes === "number" &&
    Array.isArray(m.tables) &&
    !!m.migrations &&
    Array.isArray(m.migrations.names)
  );
}
