import path from "path";

/**
 * Resolves where backup artifacts live on disk — SQL dumps, JSON snapshots,
 * metadata, backup_index.json, and restore_log.jsonl all share this one
 * directory (see index.ts / restoreLog.ts headers).
 *
 * Deliberately NOT derived from __dirname/relative-climbing off the calling
 * file's own location — that only works when code runs with its original,
 * unbundled source-tree layout intact (e.g. a rehearsal script run directly
 * via tsx). It breaks the moment this code is pulled into Next.js's server
 * bundle: next.config.ts's `output: "standalone"` relocates bundled server
 * code into a generated `.next/standalone/` tree with its own structure, so
 * `__dirname` for a bundled chunk no longer corresponds to this file's real
 * position in the repo. Confirmed in production: "Backup Now" — which runs
 * through the bundle (backupActions.ts's "use server" action -> core.ts ->
 * db-backup.ts, a direct import, not a spawned process) — resolved the
 * backup directory to `/ROOT/backups` and failed with EACCES.
 *
 * process.cwd() is not a bundler artifact — it's the Node process's actual
 * launch directory — and was already proven reliable in this exact
 * deployment (backupActions.ts's beginRestoreAction spawn uses it), so it's
 * the basis here too, with BACKUP_STORAGE_DIR as an explicit override for
 * deployments that need backups on a distinct writable volume rather than
 * wherever process.cwd() happens to be.
 *
 * Pure function, no imports beyond the language itself, no "server-only"
 * guard — on purpose. Needs to be safely importable from both the Next.js
 * server bundle (index.ts, restoreLog.ts) and standalone scripts run via
 * tsx outside it (db-backup.ts, db-verify-backup.ts), without either
 * context's constraints leaking into the other.
 */
export function resolveBackupStorageDir(customBackupDir?: string): string {
  if (customBackupDir) return customBackupDir;
  const envDir = process.env.BACKUP_STORAGE_DIR?.trim();
  if (envDir) return envDir;
  return path.join(process.cwd(), "backups");
}
