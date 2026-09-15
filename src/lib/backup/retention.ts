/**
 * Conservative grandfather-father-son retention for v1 backup directories.
 *
 * Pure planning (planRetention) is separated from execution (in backupJob) so
 * the rules are unit-testable without a filesystem or database.
 *
 * A backup's LOCAL directory may be deleted only when ALL of these hold:
 *   - it is not protected (latest recoverable, active restore target or its
 *     emergency backup, the currently running job, any PRE_RESTORE backup
 *     younger than preRestoreMinAgeDays, the newest `preRestoreKeep`
 *     PRE_RESTORE backups)
 *   - it is not the representative of a daily/weekly/monthly bucket
 *   - at least `minRecoverableNewer` NEWER recoverable backups exist
 *   - if offsite copies are configured, this backup is offsite-verified
 *     (so a recovery point is never deleted before it exists elsewhere)
 * Failed / non-recoverable backups are not recovery points; their leftovers
 * are removed after `failedMaxAgeDays`.
 *
 * Legacy (pre-v1) files are outside this policy entirely and never touched.
 * Remote (offsite) copies are never deleted automatically.
 */

export interface RetentionPolicy {
  dailyDays: number;
  weeklyWeeks: number;
  monthlyMonths: number;
  minRecoverableNewer: number;
  preRestoreKeep: number;
  preRestoreMinAgeDays: number;
  failedMaxAgeDays: number;
}

export const DEFAULT_RETENTION_POLICY: RetentionPolicy = {
  dailyDays: 7,
  weeklyWeeks: 4,
  monthlyMonths: 6,
  minRecoverableNewer: 3,
  preRestoreKeep: 3,
  preRestoreMinAgeDays: 30,
  failedMaxAgeDays: 14,
};

export interface RetentionCandidate {
  id: string;
  type: "MANUAL" | "SCHEDULED" | "PRE_RESTORE";
  createdAt: Date;
  recoverable: boolean;
  offsiteVerified: boolean;
  /** Whether the local directory still exists (already-pruned backups are ignored). */
  localPresent: boolean;
}

export interface RetentionPlan {
  keep: Array<{ id: string; reasons: string[] }>;
  delete: Array<{ id: string; reason: string }>;
}

const DAY = 24 * 60 * 60 * 1000;

function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function isoWeek(d: Date): string {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / DAY + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function utcMonth(d: Date): string {
  return d.toISOString().slice(0, 7);
}

export function planRetention(params: {
  candidates: RetentionCandidate[];
  now: Date;
  offsiteConfigured: boolean;
  protectedIds: Set<string>;
  policy?: RetentionPolicy;
}): RetentionPlan {
  const policy = params.policy ?? DEFAULT_RETENTION_POLICY;
  const now = params.now.getTime();
  const present = params.candidates.filter((c) => c.localPresent);
  const reasons = new Map<string, string[]>();
  const addReason = (id: string, reason: string) => reasons.set(id, [...(reasons.get(id) ?? []), reason]);

  for (const id of params.protectedIds) addReason(id, "protected (active job / restore reference)");

  const recoverableNewestFirst = present.filter((c) => c.recoverable).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  if (recoverableNewestFirst[0]) addReason(recoverableNewestFirst[0].id, "latest recoverable backup");

  // GFS buckets: newest recoverable backup per day / ISO week / month within the windows.
  const bucket = (keyOf: (d: Date) => string, windowMs: number, label: string) => {
    const seen = new Set<string>();
    for (const c of recoverableNewestFirst) {
      if (now - c.createdAt.getTime() > windowMs) continue;
      const key = keyOf(c.createdAt);
      if (seen.has(key)) continue;
      seen.add(key);
      addReason(c.id, `${label} ${key}`);
    }
  };
  bucket(utcDay, policy.dailyDays * DAY, "daily");
  bucket(isoWeek, policy.weeklyWeeks * 7 * DAY, "weekly");
  bucket(utcMonth, policy.monthlyMonths * 31 * DAY, "monthly");

  const preRestoreNewestFirst = present.filter((c) => c.type === "PRE_RESTORE").sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  preRestoreNewestFirst.slice(0, policy.preRestoreKeep).forEach((c) => addReason(c.id, "newest emergency (pre-restore) backups"));
  for (const c of preRestoreNewestFirst) {
    if (now - c.createdAt.getTime() < policy.preRestoreMinAgeDays * DAY) addReason(c.id, "emergency backup within minimum age");
  }

  const plan: RetentionPlan = { keep: [], delete: [] };
  for (const c of present) {
    const r = reasons.get(c.id);
    if (r && r.length > 0) {
      plan.keep.push({ id: c.id, reasons: r });
      continue;
    }
    if (!c.recoverable) {
      if (now - c.createdAt.getTime() > policy.failedMaxAgeDays * DAY) {
        plan.delete.push({ id: c.id, reason: `non-recoverable backup older than ${policy.failedMaxAgeDays} days` });
      } else {
        plan.keep.push({ id: c.id, reasons: ["recent non-recoverable backup kept for diagnosis"] });
      }
      continue;
    }
    const newerRecoverable = recoverableNewestFirst.filter((o) => o.createdAt.getTime() > c.createdAt.getTime()).length;
    if (newerRecoverable < policy.minRecoverableNewer) {
      plan.keep.push({ id: c.id, reasons: [`only ${newerRecoverable} newer recoverable backup(s)`] });
      continue;
    }
    if (params.offsiteConfigured && !c.offsiteVerified) {
      plan.keep.push({ id: c.id, reasons: ["not yet verified offsite"] });
      continue;
    }
    plan.delete.push({ id: c.id, reason: `outside retention; superseded by ${newerRecoverable} newer recoverable backups` });
  }
  return plan;
}
