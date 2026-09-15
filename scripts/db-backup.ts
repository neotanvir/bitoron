import { runBackupJob } from "../src/lib/backup/backupJob";
import { runScheduledMaintenance } from "../src/lib/backup/scheduler";
import { buildBackupJobDeps } from "../src/lib/backup/serverDeps";
import { sanitizeRestoreErrorMessage } from "../src/lib/backup/sanitizeError";

/**
 * CLI for the production backup engine (the same code the Backup & Recovery
 * Center and the scheduler endpoint run).
 *
 *   npm run db:backup                      manual backup → verify → offsite (no retention)
 *   npm run db:backup -- --scheduled       full scheduled maintenance (backup, retention, stale alerts)
 *
 * Connection: DIRECT_URL (preferred) or DATABASE_URL from the environment.
 * Output: statuses and ids only — never paths with credentials, URLs or secrets.
 * Exit code: 0 only when the new backup is RECOVERABLE.
 */

export { resolveBackupDatabaseUrl as resolveBackupConnectionString } from "../src/lib/backup/sqlClient";

async function main() {
  const scheduled = process.argv.includes("--scheduled");
  const deps = buildBackupJobDeps();
  try {
    if (scheduled) {
      const summary = await runScheduledMaintenance(deps);
      console.log(JSON.stringify(summary, null, 2));
      process.exitCode = summary.backup.ok ? 0 : 1;
    } else {
      const result = await runBackupJob(deps, { type: "MANUAL", createdBy: "system:cli", runRetention: false });
      console.log(
        JSON.stringify(
          {
            ok: result.ok,
            busy: result.busy,
            backupId: result.backupId,
            status: result.status,
            recoverable: result.recoverable,
            offsiteStatus: result.offsiteStatus,
            failureStage: result.failureStage,
            error: result.error,
          },
          null,
          2,
        ),
      );
      process.exitCode = result.ok ? 0 : 1;
    }
  } finally {
    await deps.prisma.$disconnect().catch(() => undefined);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("❌ Backup failed:", sanitizeRestoreErrorMessage(err));
    process.exit(1);
  });
}
