import crypto from "crypto";
import { runBackupJob, runRestoreTrialJob, type BackupJobDeps, type BackupJobResult } from "./backupJob";
import { readBackupConfig } from "./config";
import { getBackupHealthSummary, type BackupHealthSummary } from "./monitoring";
import { sendBackupAlert } from "./notifications";
import { expireStaleRestoreRequests } from "./restoreFlow";

/**
 * Scheduled maintenance, invoked by an external scheduler (Hostinger cron or
 * any cron able to send an HTTPS request) through the token-protected
 * /api/internal/backups/scheduled endpoint. Nothing here depends on a browser
 * being open or on in-process timers surviving restarts.
 */

/** Constant-time bearer token check. A missing/short secret disables the endpoints entirely. */
export function isAuthorizedCronRequest(authorizationHeader: string | null, secret: string | null): boolean {
  if (!secret || !authorizationHeader) return false;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const provided = crypto.createHash("sha256").update(match[1].trim()).digest();
  const expected = crypto.createHash("sha256").update(secret).digest();
  return crypto.timingSafeEqual(provided, expected);
}

export interface ScheduledRunSummary {
  startedAt: string;
  finishedAt: string;
  expiredRestoreRequests: number;
  backup: Pick<BackupJobResult, "ok" | "busy" | "backupId" | "status" | "recoverable" | "offsiteStatus" | "failureStage" | "error">;
  retention: { deleted: number; kept: number; errors: number } | null;
  restoreTrial: { ran: boolean; ok: boolean | null; error: string | null };
  health: Pick<BackupHealthSummary, "freshness" | "lastRecoverableAgeHours" | "recoverableCount">;
}

export async function runScheduledMaintenance(deps: BackupJobDeps): Promise<ScheduledRunSummary> {
  const startedAt = deps.now();
  const config = readBackupConfig(deps.env);
  const expired = await expireStaleRestoreRequests(deps);

  const backup = await runBackupJob(deps, { type: "SCHEDULED", createdBy: "system:scheduler", runRetention: true });

  let restoreTrial: ScheduledRunSummary["restoreTrial"] = { ran: false, ok: null, error: null };
  if (backup.ok && backup.recordId && config.trialOnSchedule && config.trialEnabled) {
    const trial = await runRestoreTrialJob(deps, backup.recordId);
    restoreTrial = { ran: true, ok: trial.ok, error: trial.error };
  }

  const health = await getBackupHealthSummary(deps);
  if (health.freshness === "CRITICAL" || health.freshness === "NONE") {
    await sendBackupAlert(
      { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
      {
        kind: "BACKUP_STALE",
        subject: health.freshness === "NONE" ? "No recoverable database backup exists" : "The latest recoverable database backup is stale",
        lines: [
          health.lastRecoverable ? `Latest recoverable: ${health.lastRecoverable.backupId} (${health.lastRecoverableAgeHours} h old)` : "No recoverable backup found.",
          `Last scheduled run: ${backup.ok ? "succeeded" : `failed (${backup.failureStage ?? "unknown"})`}`,
        ],
        dedupeKey: "BACKUP_STALE",
        minIntervalMinutes: 12 * 60,
      },
    );
  }

  return {
    startedAt: startedAt.toISOString(),
    finishedAt: deps.now().toISOString(),
    expiredRestoreRequests: expired,
    backup: {
      ok: backup.ok,
      busy: backup.busy,
      backupId: backup.backupId,
      status: backup.status,
      recoverable: backup.recoverable,
      offsiteStatus: backup.offsiteStatus,
      failureStage: backup.failureStage,
      error: backup.error,
    },
    retention: backup.retention
      ? { deleted: backup.retention.deleted.length, kept: backup.retention.planned.keep.length, errors: backup.retention.errors.length }
      : null,
    restoreTrial,
    health: { freshness: health.freshness, lastRecoverableAgeHours: health.lastRecoverableAgeHours, recoverableCount: health.recoverableCount },
  };
}
