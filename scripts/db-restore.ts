import { executeRestoreRequest } from "../src/lib/backup/restoreFlow";
import { buildRestoreFlowDeps } from "../src/lib/backup/serverDeps";
import { sanitizeRestoreErrorMessage } from "../src/lib/backup/sanitizeError";

/**
 * Manual executor for a restore request that was already authorized AND
 * atomically claimed (status EXECUTION_CLAIMED) through the Backup & Recovery
 * Center. Normally the Center runs the executor itself; this exists for an
 * operator to resume a claimed request whose server process restarted before
 * the executor began. It cannot authorize, claim, or skip any gate:
 * executeRestoreRequest refuses anything that is not EXECUTION_CLAIMED and
 * re-checks every precondition (restore enabled, target recoverable, schema
 * version, emergency backup RECOVERABLE) before touching data.
 *
 *   npx tsx -r ./scripts/mock-server-only.js scripts/db-restore.ts <restoreRequestId>
 */

async function main() {
  const requestId = process.argv[2];
  if (!requestId) {
    console.error("Usage: tsx scripts/db-restore.ts <restoreRequestId>");
    process.exit(2);
  }
  const deps = buildRestoreFlowDeps();
  try {
    const result = await executeRestoreRequest(deps, requestId);
    console.log(JSON.stringify(result ? { id: result.id, status: result.status, failureStage: result.failureStage, failureReason: result.failureReason } : { error: "not found" }, null, 2));
    process.exitCode = result?.status === "COMPLETED" ? 0 : 1;
  } finally {
    await deps.prisma.$disconnect().catch(() => undefined);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("[db-restore] Unhandled error:", sanitizeRestoreErrorMessage(err));
    process.exit(1);
  });
}
