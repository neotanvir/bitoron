import path from "path";
import type { PrismaClient } from "@prisma/client";
import { readBackupConfig, restoreConfigurationBlockers } from "./config";
import { LOCK_KEYS } from "./jobLock";
import { resolveOffsiteConfig, type OffsiteConfigState } from "./offsite";
import { DEFAULT_RETENTION_POLICY, type RetentionPolicy } from "./retention";
import { RECOVERABLE_BACKUP_STATUSES, toBackupRecordDTO, type BackupRecordDTO, type RestoreRequestDTO } from "./restoreDto";
import { backupRestoreBlockers, getActiveRestoreOverview, readLiveMigrations, readManifestForRecord } from "./restoreFlow";

/**
 * Read models for the Backup & Recovery Center and the monitoring endpoint.
 * Credential-free by construction: only DTOs, counts, timestamps and
 * configuration STATES (never values) leave this module.
 */

export type Freshness = "OK" | "WARNING" | "CRITICAL" | "NONE";

export interface BackupHealthSummary {
  generatedAt: string;
  freshness: Freshness;
  lastRecoverable: BackupRecordDTO | null;
  lastRecoverableAgeHours: number | null;
  lastFailed: BackupRecordDTO | null;
  lastVerification: { backupId: string; at: string; recoverable: boolean } | null;
  lastRestoreTest: { backupId: string; at: string } | null;
  lastScheduled: { backupId: string; at: string; recoveryState: string } | null;
  backupCount: number;
  recoverableCount: number;
  failedLast7Days: number;
  offsite: { state: OffsiteConfigState; issues: string[]; lastUpload: { backupId: string; status: string; error: string | null } | null };
  retention: { enabled: boolean; policy: RetentionPolicy; locallyPrunedCount: number };
  storage: { configured: boolean; outsideApplicationDirectory: boolean };
  scheduler: { endpointEnabled: boolean; thresholdHours: number };
  locks: { backupRunning: boolean; restoreRunning: boolean };
}

export async function getBackupHealthSummary(deps: {
  prisma: PrismaClient;
  env: Record<string, string | undefined>;
  now: () => Date;
  root: string;
}): Promise<BackupHealthSummary> {
  const config = readBackupConfig(deps.env);
  const now = deps.now();
  const db = deps.prisma;

  const [lastRecoverable, lastFailed, lastVerified, lastTested, lastScheduled, backupCount, recoverableCount, failedLast7Days, lastOffsite, pruned, locks] =
    await Promise.all([
      db.backupRecord.findFirst({ where: { status: { in: [...RECOVERABLE_BACKUP_STATUSES] }, formatVersion: { not: null }, localDeletedAt: null }, orderBy: { createdAt: "desc" } }),
      db.backupRecord.findFirst({ where: { status: "FAILED" }, orderBy: { createdAt: "desc" } }),
      db.backupRecord.findFirst({ where: { verifiedAt: { not: null }, formatVersion: { not: null } }, orderBy: { verifiedAt: "desc" } }),
      db.backupRecord.findFirst({ where: { restoreTestedAt: { not: null } }, orderBy: { restoreTestedAt: "desc" } }),
      db.backupRecord.findFirst({ where: { type: "SCHEDULED" }, orderBy: { createdAt: "desc" } }),
      db.backupRecord.count(),
      db.backupRecord.count({ where: { status: { in: [...RECOVERABLE_BACKUP_STATUSES] }, formatVersion: { not: null }, localDeletedAt: null } }),
      db.backupRecord.count({ where: { status: "FAILED", createdAt: { gte: new Date(now.getTime() - 7 * 86400000) } } }),
      db.backupRecord.findFirst({ where: { offsiteStatus: { in: ["UPLOADED_VERIFIED", "FAILED"] } }, orderBy: { createdAt: "desc" } }),
      db.backupRecord.count({ where: { localDeletedAt: { not: null } } }),
      db.backupJobLock.findMany({ where: { key: { in: [LOCK_KEYS.backup, LOCK_KEYS.restore] } } }),
    ]);

  const ageHours = lastRecoverable ? (now.getTime() - lastRecoverable.createdAt.getTime()) / 3600000 : null;
  const freshness: Freshness =
    ageHours === null ? "NONE" : ageHours <= config.freshnessWarnHours ? "OK" : ageHours <= config.freshnessCriticalHours ? "WARNING" : "CRITICAL";
  const offsite = resolveOffsiteConfig(deps.env);
  const appDir = path.resolve(process.cwd());
  const rel = path.relative(appDir, path.resolve(deps.root));
  const lockActive = (key: string) => locks.some((l) => l.key === key && l.expiresAt.getTime() > now.getTime());

  return {
    generatedAt: now.toISOString(),
    freshness,
    lastRecoverable: lastRecoverable ? toBackupRecordDTO(lastRecoverable) : null,
    lastRecoverableAgeHours: ageHours === null ? null : Math.round(ageHours * 10) / 10,
    lastFailed: lastFailed ? toBackupRecordDTO(lastFailed) : null,
    lastVerification: lastVerified
      ? { backupId: lastVerified.timestampId, at: lastVerified.verifiedAt!.toISOString(), recoverable: (RECOVERABLE_BACKUP_STATUSES as readonly string[]).includes(lastVerified.status) }
      : null,
    lastRestoreTest: lastTested ? { backupId: lastTested.timestampId, at: lastTested.restoreTestedAt!.toISOString() } : null,
    lastScheduled: lastScheduled ? { backupId: lastScheduled.timestampId, at: lastScheduled.createdAt.toISOString(), recoveryState: toBackupRecordDTO(lastScheduled).recoveryState } : null,
    backupCount,
    recoverableCount,
    failedLast7Days,
    offsite: {
      state: offsite.state,
      issues: offsite.issues,
      lastUpload: lastOffsite ? { backupId: lastOffsite.timestampId, status: lastOffsite.offsiteStatus, error: lastOffsite.offsiteError } : null,
    },
    retention: { enabled: config.retentionEnabled, policy: DEFAULT_RETENTION_POLICY, locallyPrunedCount: pruned },
    storage: { configured: config.storageDirConfigured, outsideApplicationDirectory: rel.startsWith("..") || path.isAbsolute(rel) },
    scheduler: { endpointEnabled: Boolean(config.cronSecret), thresholdHours: config.freshnessWarnHours },
    locks: { backupRunning: lockActive(LOCK_KEYS.backup), restoreRunning: lockActive(LOCK_KEYS.restore) },
  };
}

export interface BackupHistoryItem extends BackupRecordDTO {
  restoreBlockers: string[];
}

export interface BackupCenterState {
  summary: BackupHealthSummary;
  restore: { enabled: boolean; trialEnabled: boolean; configurationBlockers: string[]; maxAgeDays: number };
  history: BackupHistoryItem[];
  activeRestore: { mine: RestoreRequestDTO | null; other: { status: string; createdAt: string } | null };
}

export async function getBackupCenterState(deps: {
  prisma: PrismaClient;
  env: Record<string, string | undefined>;
  now: () => Date;
  root: string;
  actorId: string;
}): Promise<BackupCenterState> {
  const config = readBackupConfig(deps.env);
  const [summary, records, activeRestore] = await Promise.all([
    getBackupHealthSummary(deps),
    deps.prisma.backupRecord.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    getActiveRestoreOverview(deps, { id: deps.actorId }),
  ]);
  let liveMigrations: string[] | null = null;
  try {
    liveMigrations = await readLiveMigrations(deps.prisma);
  } catch {
    liveMigrations = null;
  }
  const configurationBlockers = restoreConfigurationBlockers(config);
  const now = deps.now();
  const history = records.map((r) => {
    const dto = toBackupRecordDTO(r);
    const blockers = [...configurationBlockers];
    blockers.push(...backupRestoreBlockers({ record: r, manifest: readManifestForRecord(deps.root, r), liveMigrations, now, maxAgeDays: config.restoreMaxAgeDays }));
    if (activeRestore.mine || activeRestore.other) blockers.push("A restore request is already active.");
    if (summary.locks.restoreRunning) blockers.push("A restore or trial restore is running.");
    return { ...dto, restoreBlockers: Array.from(new Set(blockers)) };
  });
  return {
    summary,
    restore: { enabled: config.restoreEnabled, trialEnabled: config.trialEnabled, configurationBlockers, maxAgeDays: config.restoreMaxAgeDays },
    history,
    activeRestore,
  };
}
