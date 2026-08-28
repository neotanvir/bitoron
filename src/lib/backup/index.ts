import "server-only";
import fs from "fs";
import path from "path";
import crypto from "crypto";

/**
 * Reads backup history straight from `backups/backup_index.json` + the
 * per-backup metadata files that `scripts/db-backup.ts` already writes.
 * Deliberately file-first, not database-first: the files are what
 * `scripts/db-backup.ts` has always produced and what actually gets shipped
 * to Hostinger SFTP offsite — `BackupRecord` rows are a queryable cache
 * derived from these files (see core.ts), never the other way around.
 */

export interface BackupIndexEntry {
  timestamp: string;
  timestampId: string;
  gitCommit: string;
  dbHost: string;
  projectRef: string;
  sqlBackupFile: string | null;
  compressedSqlBackupFile: string | null;
  jsonBackupFile: string;
  metadataFile: string;
  totalSizeKb: number;
  status: "ACTIVE" | "ARCHIVED";
}

export interface BackupMetadata {
  timestamp: string;
  timestampId: string;
  gitCommit: string;
  dbHost: string;
  projectRef: string;
  sqlBackupFile: string | null;
  compressedSqlBackupFile: string | null;
  jsonBackupFile: string;
  metadataFile: string;
  totalSizeKb: number;
  rowCounts: Record<string, number>;
}

export function resolveBackupDir(customBackupDir?: string): string {
  const projectRoot = path.resolve(__dirname, "../../..");
  return customBackupDir || path.join(projectRoot, "backups");
}

/** Never throws — a missing/corrupt index means "no backups yet", not a crash. */
export function readBackupIndex(customBackupDir?: string): BackupIndexEntry[] {
  const indexPath = path.join(resolveBackupDir(customBackupDir), "backup_index.json");
  if (!fs.existsSync(indexPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(indexPath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readBackupMetadata(entry: BackupIndexEntry, customBackupDir?: string): BackupMetadata | null {
  const metaPath = path.join(resolveBackupDir(customBackupDir), entry.metadataFile);
  if (!fs.existsSync(metaPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, "utf8")) as BackupMetadata;
  } catch {
    return null;
  }
}

/**
 * Local file status for one backup — does NOT touch the network. Every size
 * comes from `fs.statSync`, never from the (possibly stale) index numbers,
 * so a partially-written or since-deleted file is caught rather than trusted.
 */
export interface LocalBackupFileStatus {
  file: string;
  exists: boolean;
  sizeBytes: number | null;
}

export function checkLocalBackupFiles(entry: BackupIndexEntry, customBackupDir?: string): LocalBackupFileStatus[] {
  const dir = resolveBackupDir(customBackupDir);
  const files = [entry.compressedSqlBackupFile, entry.sqlBackupFile, entry.jsonBackupFile, entry.metadataFile].filter(
    (f): f is string => Boolean(f),
  );
  return files.map((file) => {
    const full = path.join(dir, file);
    const exists = fs.existsSync(full);
    return { file, exists, sizeBytes: exists ? fs.statSync(full).size : null };
  });
}

/** sha256 of a file, streamed (never loads a multi-hundred-MB dump fully into memory). */
export function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

/** Picks the file whose integrity actually matters for restore — the compressed dump if present, else the raw dump, else the JSON snapshot. */
export function primaryIntegrityFile(entry: BackupIndexEntry): string | null {
  return entry.compressedSqlBackupFile || entry.sqlBackupFile || entry.jsonBackupFile || null;
}
