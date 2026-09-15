import { NextResponse } from "next/server";
import { readBackupConfig } from "@/lib/backup/config";
import { runScheduledMaintenance, isAuthorizedCronRequest } from "@/lib/backup/scheduler";
import { sanitizeRestoreErrorMessage } from "@/lib/backup/sanitizeError";
import { buildBackupJobDeps } from "@/lib/backup/serverDeps";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// A daily backup of a small application database completes in seconds; allow headroom.
export const maxDuration = 600;

/**
 * Daily scheduled backup + verification + offsite + retention + stale alerts.
 *
 * Invoke with:  POST /api/internal/backups/scheduled
 *               Authorization: Bearer <BACKUP_CRON_SECRET>
 *
 * Disabled (404) unless BACKUP_CRON_SECRET (≥ 32 chars) is configured. The
 * response contains only statuses/ids — never paths, URLs or credentials.
 */
export async function POST(request: Request) {
  const config = readBackupConfig();
  if (!config.cronSecret) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!isAuthorizedCronRequest(request.headers.get("authorization"), config.cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runScheduledMaintenance(buildBackupJobDeps());
    const status = summary.backup.ok ? 200 : summary.backup.busy ? 409 : 500;
    return NextResponse.json(summary, { status, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[backup-scheduler] Scheduled maintenance crashed:", sanitizeRestoreErrorMessage(err));
    return NextResponse.json({ error: "Scheduled maintenance failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
