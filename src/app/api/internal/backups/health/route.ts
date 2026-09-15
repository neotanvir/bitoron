import { NextResponse } from "next/server";
import { readBackupConfig } from "@/lib/backup/config";
import { getBackupHealthSummary } from "@/lib/backup/monitoring";
import { isAuthorizedCronRequest } from "@/lib/backup/scheduler";
import { buildBackupJobDeps } from "@/lib/backup/serverDeps";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Backup freshness for external monitoring (uptime checkers, cron).
 *
 *   GET /api/internal/backups/health    Authorization: Bearer <BACKUP_CRON_SECRET>
 *
 * 200 when the newest RECOVERABLE backup is within BACKUP_MAX_AGE_HOURS,
 * 503 otherwise. Disabled (404) unless BACKUP_CRON_SECRET is configured.
 */
export async function GET(request: Request) {
  const config = readBackupConfig();
  if (!config.cronSecret) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), config.cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const deps = buildBackupJobDeps();
  const s = await getBackupHealthSummary(deps);
  const body = {
    freshness: s.freshness,
    lastRecoverableBackupId: s.lastRecoverable?.backupId ?? null,
    lastRecoverableAgeHours: s.lastRecoverableAgeHours,
    recoverableCount: s.recoverableCount,
    failedLast7Days: s.failedLast7Days,
    lastRestoreTestAt: s.lastRestoreTest?.at ?? null,
    offsite: { state: s.offsite.state, lastUploadStatus: s.offsite.lastUpload?.status ?? null },
    generatedAt: s.generatedAt,
  };
  return NextResponse.json(body, { status: s.freshness === "OK" ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
