import "server-only";
import fs from "fs";
import path from "path";

/**
 * Append-only restore audit trail, stored as JSON Lines on disk (and mirrored
 * to Hostinger SFTP alongside backups). This exists because a database
 * restore replaces the database wholesale — any restore record written only
 * to `AuditLog` would be destroyed by the very operation it's auditing. This
 * file is the canonical source of truth for "what restores have happened";
 * `AuditLog` gets a `RESTORE_COMPLETED`/`RESTORE_FAILED` row re-inserted
 * *after* a restore finishes, as a convenience mirror, never as the record
 * of truth.
 *
 * Never write a plaintext restore code or any password/connection-string
 * value into an entry — see RestoreLogEntry's field list, which deliberately
 * has no room for either.
 */

const LOG_FILENAME = "restore_log.jsonl";

export interface RestoreLogEntry {
  requestId: string;
  timestamp: string;
  event:
    | "REQUEST_CREATED"
    | "CODE_SENT"
    | "CODE_VERIFIED"
    | "CODE_FAILED"
    | "CODE_ABORTED_TOO_MANY_ATTEMPTS"
    | "EMERGENCY_BACKUP_STARTED"
    | "EMERGENCY_BACKUP_COMPLETED"
    | "EMERGENCY_BACKUP_FAILED"
    | "EMERGENCY_BACKUP_VERIFICATION_FAILED"
    | "RESTORE_STARTED"
    | "DATABASE_REPLACEMENT_RECONCILED"
    | "RESTORE_COMPLETED"
    | "RESTORE_FAILED"
    | "HEALTH_CHECK_RESULT"
    | "UNKNOWN_RECOVERY_REQUIRED";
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
  details?: Record<string, unknown>;
}

function resolveLogPath(customBackupDir?: string): string {
  const projectRoot = path.resolve(__dirname, "../../..");
  const backupDir = customBackupDir || path.join(projectRoot, "backups");
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  return path.join(backupDir, LOG_FILENAME);
}

/**
 * Appends one entry. Fire-and-verify: throws on failure rather than
 * swallowing it, because a restore-flow step that can't record itself must
 * not be treated as if it silently succeeded — callers in restoreFlow.ts
 * should treat a throw here the same as any other step failure.
 */
export function appendRestoreLogEntry(entry: RestoreLogEntry, customBackupDir?: string): void {
  const logPath = resolveLogPath(customBackupDir);
  const line = JSON.stringify({ ...entry, timestamp: entry.timestamp || new Date().toISOString() });
  fs.appendFileSync(logPath, line + "\n", "utf8");
}

/** Reads and parses every entry, oldest first. Skips (rather than throws on) any corrupt line — one bad line must never hide the rest of the trail. */
export function readRestoreLog(customBackupDir?: string): RestoreLogEntry[] {
  const logPath = resolveLogPath(customBackupDir);
  if (!fs.existsSync(logPath)) return [];

  const raw = fs.readFileSync(logPath, "utf8");
  const entries: RestoreLogEntry[] = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      entries.push(JSON.parse(trimmed) as RestoreLogEntry);
    } catch {
      // Corrupt line — skip it, don't let it take down the whole read.
    }
  }
  return entries;
}

export function readRestoreLogForRequest(requestId: string, customBackupDir?: string): RestoreLogEntry[] {
  return readRestoreLog(customBackupDir).filter((e) => e.requestId === requestId);
}
