import { resolveBackupRoot } from "../src/lib/backup/paths";
import { verifyBackup } from "../src/lib/backup/verify";

/**
 * Verifies ONE backup by id, from its files alone (no database needed):
 *
 *   npm run db:verify-backup -- bk_20260915T101500Z_1a2b3c4d5e6f [--root=/abs/backup/dir]
 *
 * There is intentionally no "latest" default and no fallback to another
 * backup. Exit code 0 only when the backup is RECOVERABLE.
 */

async function main() {
  const backupId = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const rootArg = process.argv.find((a) => a.startsWith("--root="))?.slice("--root=".length);
  if (!backupId) {
    console.error("Usage: db:verify-backup -- <backupId> [--root=<backup directory>]");
    process.exit(2);
  }
  const result = await verifyBackup({ root: resolveBackupRoot(rootArg), backupId });
  for (const c of result.checks) console.log(`${c.status === "PASS" ? "✅" : "❌"} ${c.check}: ${c.details}`);
  console.log(result.recoverable ? "\nRECOVERABLE" : result.integrityVerified ? "\nVERIFIED (integrity only) — NOT recoverable" : "\nNOT RECOVERABLE");
  process.exitCode = result.recoverable ? 0 : 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error("❌ Verification error:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
