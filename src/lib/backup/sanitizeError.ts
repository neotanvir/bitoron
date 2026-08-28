/**
 * Centralized sanitizer for anything derived from a backup or restore
 * failure before it's stored in BackupRecord.errorMessage,
 * RestoreRequest.failureReason, appended to restore_log.jsonl, or otherwise
 * surfaced (the Center's UI renders these fields directly to the
 * SUPER_ADMIN). Exists because of a confirmed leak: execSync's thrown error
 * includes the full shell command it ran — `pg_dump`/`psql` invocations
 * historically embedded the connection string as a
 * `--dbname="postgresql://user:password@host:port/db"` argument, so an
 * unsanitized error message stored/logged the database password verbatim
 * the first time that command failed for any reason. Found during a
 * scratch-DB rehearsal, not in production, but the same code paths run
 * against production's real credentials. Despite the name (this predates
 * its use for backup errors too — see core.ts's runBackupAndRecord and
 * reverifyBackup), it's applied to both.
 *
 * Note this is defense in depth, not the primary fix for that specific
 * leak shape: scripts/db-backup.ts and scripts/db-restore.ts no longer put
 * the password on the command line at all (see pgConnection.ts) — but this
 * sanitizer still matters for any other error text that might embed a
 * connection string from some other source.
 *
 * Pure function, no imports beyond the language itself — deliberately
 * dependency-free so every call site can use it without pulling in
 * anything else, and so it's trivially unit-testable in isolation.
 */
export function sanitizeRestoreErrorMessage(input: unknown): string {
  const raw = input instanceof Error ? input.message : typeof input === "string" ? input : String(input);
  return (
    raw
      // postgres://user:password@host:port/db and postgresql:// variants —
      // keep user/host/port/db visible (useful for diagnosing what actually
      // failed), redact only the password.
      .replace(/(postgres(?:ql)?:\/\/[^:/@\s"]+):([^@/\s"]+)@/gi, "$1:****@")
      // Defensive fallback for any other `://user:password@` shaped URL
      // that isn't a postgres one but still embeds a credential the same way.
      .replace(/([a-z][a-z0-9+.-]*:\/\/[^:/@\s"]+):([^@/\s"]+)@/gi, "$1:****@")
  );
}
