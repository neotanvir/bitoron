import { resolveHealthCheckBaseUrl } from "./healthChecks";
import { RESTORE_SESSION_MAX_AGE_MINUTES_DEFAULT } from "./restoreLimits";

/**
 * Environment-derived configuration for the backup system. Every switch that
 * can change production behaviour defaults to the SAFE value:
 *
 *   BACKUP_RESTORE_ENABLED           "true" to allow real restores (default: disabled)
 *   BACKUP_RESTORE_TRIAL_ENABLED     "true" to allow rolled-back trial restores (default: disabled)
 *   BACKUP_RESTORE_TRIAL_ON_SCHEDULE "true" to run a trial after each scheduled backup (default: off)
 *   BACKUP_RESTORE_MAX_AGE_DAYS      newest restorable backup age (default 30)
 *   BACKUP_RESTORE_REQUESTS_PER_HOUR restore requests per SUPER_ADMIN per hour (default 5)
 *   BACKUP_RESTORE_SESSION_MAX_AGE_MINUTES  max sign-in age of the requesting session (default 720)
 *   BACKUP_RETENTION_ENABLED         "true" to enable automatic (conservative) retention (default: DISABLED — nothing is deleted)
 *   BACKUP_MAX_AGE_HOURS             freshness warning threshold (default 26; critical at 2×)
 *   BACKUP_CRON_SECRET               bearer token for /api/internal/backups/* (≥ 32 chars; unset = endpoints disabled)
 *   BACKUP_STORAGE_DIR               absolute directory OUTSIDE the deployed app (recommended)
 *   BACKUP_ALERT_EMAILS              alert recipients (default: ACTIVE SUPER_ADMIN emails)
 *   RESTORE_HEALTH_CHECK_BASE_URL    required for restore (no localhost fallback)
 *   DIRECT_URL                       required for restore (never the transaction pooler)
 *   BETTER_AUTH_SECRET               required for binding authorization to a session
 */

export interface BackupConfig {
  restoreEnabled: boolean;
  trialEnabled: boolean;
  trialOnSchedule: boolean;
  restoreMaxAgeDays: number;
  /** Max restore requests per SUPER_ADMIN per rolling hour (database-counted, not in-memory). */
  restoreRequestsPerHour: number;
  /** A restore may only be requested from a session signed in within this many minutes. */
  restoreSessionMaxAgeMinutes: number;
  retentionEnabled: boolean;
  freshnessWarnHours: number;
  freshnessCriticalHours: number;
  cronSecret: string | null;
  sessionSecret: string | null;
  healthBaseUrl: string | null;
  restoreDatabaseConfigured: boolean;
  backupDatabaseConfigured: boolean;
  storageDirConfigured: boolean;
}

function positiveNumber(raw: string | undefined, fallback: number): number {
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function readBackupConfig(env: Record<string, string | undefined> = process.env): BackupConfig {
  const secret = env.BACKUP_CRON_SECRET?.trim() ?? "";
  const sessionSecret = env.BETTER_AUTH_SECRET?.trim() ?? "";
  const warn = positiveNumber(env.BACKUP_MAX_AGE_HOURS, 26);
  return {
    restoreEnabled: env.BACKUP_RESTORE_ENABLED?.trim() === "true",
    trialEnabled: env.BACKUP_RESTORE_TRIAL_ENABLED?.trim() === "true",
    trialOnSchedule: env.BACKUP_RESTORE_TRIAL_ON_SCHEDULE?.trim() === "true",
    restoreMaxAgeDays: positiveNumber(env.BACKUP_RESTORE_MAX_AGE_DAYS, 30),
    restoreRequestsPerHour: Math.trunc(positiveNumber(env.BACKUP_RESTORE_REQUESTS_PER_HOUR, 5)),
    restoreSessionMaxAgeMinutes: positiveNumber(env.BACKUP_RESTORE_SESSION_MAX_AGE_MINUTES, RESTORE_SESSION_MAX_AGE_MINUTES_DEFAULT),
    // Opt-in (owner decision 2026-09-15): automatic deletion only when explicitly "true".
    retentionEnabled: env.BACKUP_RETENTION_ENABLED?.trim() === "true",
    freshnessWarnHours: warn,
    freshnessCriticalHours: warn * 2,
    cronSecret: secret.length >= 32 ? secret : null,
    sessionSecret: sessionSecret.length >= 16 ? sessionSecret : null,
    healthBaseUrl: resolveHealthCheckBaseUrl(env),
    restoreDatabaseConfigured: Boolean(env.DIRECT_URL?.trim()),
    backupDatabaseConfigured: Boolean(env.DIRECT_URL?.trim() || env.DATABASE_URL?.trim()),
    storageDirConfigured: Boolean(env.BACKUP_STORAGE_DIR?.trim()),
  };
}

/** Global reasons a real restore cannot start right now (credential-free). */
export function restoreConfigurationBlockers(config: BackupConfig): string[] {
  const blockers: string[] = [];
  if (!config.restoreEnabled) blockers.push("Restore is disabled (BACKUP_RESTORE_ENABLED is not \"true\"). Requires owner approval.");
  if (!config.restoreDatabaseConfigured) blockers.push("DIRECT_URL is not configured (restores never use the transaction pooler).");
  if (!config.healthBaseUrl) blockers.push("RESTORE_HEALTH_CHECK_BASE_URL is not configured (post-restore health checks cannot run).");
  if (!config.sessionSecret) blockers.push("BETTER_AUTH_SECRET is missing or too short to bind authorization to a session.");
  return blockers;
}
