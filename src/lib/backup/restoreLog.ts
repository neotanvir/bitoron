import fs from "fs";
import path from "path";
import { resolveBackupRoot, ensureSecureDir, resolveInside } from "./paths";

/**
 * Append-only restore audit trail, stored as JSON Lines OUTSIDE the database
 * (a restore replaces application tables, so a trail kept only in AuditLog
 * would be destroyed by the operation it records). Every append is fsynced
 * before the caller proceeds, and every destructive stage is logged BEFORE it
 * starts. When offsite storage is configured the file is also mirrored to
 * `<HOSTINGER_SFTP_PATH>/logs/restore_log.jsonl` (see offsite.ts).
 *
 * Durability across deployments: set BACKUP_STORAGE_DIR to a directory
 * outside the deployed application directory (docs/PRODUCTION_BACKUP_RECOVERY.md).
 *
 * Entries never contain authorization codes, code hashes/salts, session
 * identifiers, passwords, connection strings or tokens — the entry type has
 * no field for any of them and `details` values are restricted to primitives.
 */

const LOG_FILENAME = "restore_log.jsonl";

export type RestoreLogEvent =
  | "REQUEST_CREATED"
  | "REQUEST_ALERT_SENT"
  | "REQUEST_ALERT_FAILED"
  | "REQUEST_EXPIRED"
  | "CODE_SENT"
  | "CODE_SEND_FAILED"
  | "CODE_VERIFIED"
  | "CODE_FAILED"
  | "CODE_ABORTED_TOO_MANY_ATTEMPTS"
  | "REQUEST_ABORTED"
  | "EXECUTION_CLAIMED"
  | "PRECONDITION_FAILED"
  | "EMERGENCY_BACKUP_STARTED"
  | "EMERGENCY_BACKUP_COMPLETED"
  | "EMERGENCY_BACKUP_FAILED"
  | "EMERGENCY_BACKUP_VERIFICATION_FAILED"
  | "RESTORE_STARTED"
  | "RESTORE_ROLLED_BACK"
  | "RESTORE_COMMITTED"
  | "DATABASE_REPLACEMENT_RECONCILED"
  | "HEALTH_CHECK_RESULT"
  | "RESTORE_COMPLETED"
  | "RESTORE_FAILED"
  | "EXECUTOR_LEASE_EXPIRED"
  | "UNKNOWN_RECOVERY_REQUIRED"
  | "LOG_MIRROR_FAILED"
  | "AUTHORIZATION_TRAIL_FAILED";

export interface RestoreLogEntry {
  requestId: string;
  timestamp: string;
  event: RestoreLogEvent;
  requestingSuperAdminId: string;
  requestingSuperAdminEmail?: string | null;
  selectedBackupId?: string;
  selectedBackupTimestampId?: string;
  selectedBackupSha256?: string | null;
  emergencyBackupId?: string;
  emergencyBackupTimestampId?: string;
  healthCheckResult?: Record<string, unknown>;
  failureReason?: string;
  applicationVersion?: string;
  gitCommit?: string;
  details?: Record<string, string | number | boolean | null>;
}

export function restoreLogPath(customBackupDir?: string): string {
  const root = resolveBackupRoot(customBackupDir);
  ensureSecureDir(root);
  return resolveInside(root, LOG_FILENAME);
}

/**
 * Appends one entry and fsyncs it. Throws on failure — a restore-flow step
 * that cannot record itself must not proceed as if it had.
 */
export function appendRestoreLogEntry(entry: RestoreLogEntry, customBackupDir?: string): void {
  const logPath = restoreLogPath(customBackupDir);
  const line = `${JSON.stringify({ ...entry, timestamp: entry.timestamp || new Date().toISOString() })}\n`;
  const fd = fs.openSync(logPath, "a", 0o600);
  try {
    fs.writeSync(fd, line);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

/** Reads every entry, oldest first. Corrupt lines are skipped, never fatal. */
export function readRestoreLog(customBackupDir?: string): RestoreLogEntry[] {
  const logPath = restoreLogPath(customBackupDir);
  if (!fs.existsSync(logPath)) return [];
  const entries: RestoreLogEntry[] = [];
  for (const line of fs.readFileSync(logPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed) as RestoreLogEntry);
    } catch {
      // skip corrupt line
    }
  }
  return entries;
}

export function readRestoreLogForRequest(requestId: string, customBackupDir?: string): RestoreLogEntry[] {
  return readRestoreLog(customBackupDir).filter((e) => e.requestId === requestId);
}

export function restoreLogDirectory(customBackupDir?: string): string {
  return path.dirname(restoreLogPath(customBackupDir));
}
