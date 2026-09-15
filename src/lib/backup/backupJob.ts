import fs from "fs";
import crypto from "crypto";
import type { BackupRecord, BackupStatus, OffsiteStatus, PrismaClient } from "@prisma/client";
import { createApplicationDump } from "./appDump";
import { readBackupConfig } from "./config";
import { acquireJobLock, releaseJobLock, startLockHeartbeat, LOCK_KEYS } from "./jobLock";
import type { BackupManifest } from "./manifest";
import { sendBackupAlert, type Mailer } from "./notifications";
import { createSftpRemoteFs, resolveOffsiteConfig, uploadBackupOffsite, type OffsiteConfig, type RemoteFs } from "./offsite";
import {
  MANIFEST_FILENAME,
  artifactFileName,
  backupDirPath,
  backupFilePath,
  generateBackupId,
  isValidBackupId,
  removeBackupDirectory,
  sha256OfFile,
} from "./paths";
import { RESTORE_ACTIVE_STATUSES, RECOVERABLE_BACKUP_STATUSES, lastTrialFailed } from "./restoreDto";
import { restoreTrial, type TrialReport } from "./restoreEngine";
import { DEFAULT_RETENTION_POLICY, planRetention, type RetentionPlan, type RetentionPolicy } from "./retention";
import { sanitizeRestoreErrorMessage } from "./sanitizeError";
import { verifyBackup, type VerificationResult } from "./verify";

/**
 * Backup lifecycle orchestration. Every stage is recorded on the BackupRecord
 * as it happens, so a failure at any point leaves an honest FAILED record
 * (visible in history + alerted), never a "successful" backup:
 *
 *   lock → CREATED → dump (artifact + manifest, atomic) → VERIFYING →
 *   verify → RECOVERABLE | VERIFIED | FAILED → offsite (recorded) → retention
 */

export interface BackupJobDeps {
  /** Application database client used for records, locks and alerts. */
  prisma: PrismaClient;
  /** Creates a client for the database being dumped/trial-restored (caller disconnects via returned dispose). */
  openDumpClient: () => { client: PrismaClient; dispose: () => Promise<void> };
  root: string;
  env: Record<string, string | undefined>;
  now: () => Date;
  models: string[];
  gitCommit: string;
  appVersion: string;
  databaseHost: string;
  mailer?: Mailer | null;
  remoteFsFactory?: (config: OffsiteConfig) => RemoteFs;
  /** Test injection points. */
  dumpImpl?: typeof createApplicationDump;
  trialImpl?: typeof restoreTrial;
  retentionPolicy?: RetentionPolicy;
}

export interface BackupJobResult {
  ok: boolean;
  busy: boolean;
  backupId: string | null;
  recordId: string | null;
  status: BackupStatus | null;
  recoverable: boolean;
  /** Faithful, structurally consistent snapshot even if application tables are missing (see verify.ts). */
  snapshotConsistent: boolean;
  offsiteStatus: OffsiteStatus | null;
  failureStage: string | null;
  error: string | null;
  retention?: RetentionSummary | null;
}

export interface RetentionSummary {
  planned: RetentionPlan;
  deleted: string[];
  errors: Array<{ id: string; error: string }>;
}

const BACKUP_LOCK_LEASE_SECONDS = 600;

function errorText(err: unknown): string {
  return sanitizeRestoreErrorMessage(err).slice(0, 1000);
}

async function markFailed(prisma: PrismaClient, recordId: string, stage: string, err: unknown, now: Date): Promise<void> {
  try {
    await prisma.backupRecord.update({
      where: { id: recordId },
      data: { status: "FAILED", failureStage: stage, errorMessage: errorText(err), completedAt: now },
    });
  } catch (updateErr) {
    console.error(`[backup] Could not record FAILED stage ${stage}:`, errorText(updateErr));
  }
}

/**
 * The ONLY mapping from a verification result to a stored status. RECOVERABLE requires
 * `recoverable`; a snapshot that is merely consistent (e.g. an emergency backup of a
 * database missing required tables) is stored as VERIFIED and can never be a restore target.
 */
export function statusFromVerification(v: VerificationResult, previous?: BackupStatus, options: { lastTrialFailed?: boolean } = {}): BackupStatus {
  if (v.recoverable) {
    // A failed trial restore outranks file-level verification: re-verifying must not re-promote it.
    if (options.lastTrialFailed) return "VERIFIED";
    return previous === "RESTORE_TESTED" ? "RESTORE_TESTED" : "RECOVERABLE";
  }
  if (v.integrityVerified) return "VERIFIED";
  return "FAILED";
}

/** Status after a trial restore of a verified backup: a failed trial is never RECOVERABLE. */
export function statusAfterTrial(trialOk: boolean): BackupStatus {
  return trialOk ? "RESTORE_TESTED" : "VERIFIED";
}

export async function runBackupJob(
  deps: BackupJobDeps,
  params: { type: "MANUAL" | "SCHEDULED" | "PRE_RESTORE"; createdBy: string; runRetention?: boolean; protectedIds?: string[] },
): Promise<BackupJobResult> {
  const now = deps.now;
  const backupId = generateBackupId(now());
  const base: BackupJobResult = {
    ok: false,
    busy: false,
    backupId,
    recordId: null,
    status: null,
    recoverable: false,
    snapshotConsistent: false,
    offsiteStatus: null,
    failureStage: null,
    error: null,
  };

  const acquired = await acquireJobLock(deps.prisma, LOCK_KEYS.backup, backupId, BACKUP_LOCK_LEASE_SECONDS);
  if (!acquired) {
    return { ...base, backupId: null, busy: true, error: "Another backup is already running." };
  }
  let lockLost = false;
  const stopHeartbeat = startLockHeartbeat(deps.prisma, LOCK_KEYS.backup, backupId, BACKUP_LOCK_LEASE_SECONDS, () => (lockLost = true));

  let record: BackupRecord;
  try {
    try {
      record = await deps.prisma.backupRecord.create({
        data: {
          timestampId: backupId,
          type: params.type,
          status: "CREATED",
          formatVersion: 1,
          createdBy: params.createdBy,
          startedAt: now(),
          gitCommit: deps.gitCommit,
          dbHost: deps.databaseHost,
        },
      });
    } catch (err) {
      // Without a record the backup cannot be tracked — do not produce an untracked artifact.
      const error = errorText(err);
      await sendBackupAlert(
        { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now },
        { kind: "BACKUP_FAILED", subject: "Backup could not start (record creation failed)", lines: [error], dedupeKey: "BACKUP_RECORD_FAILED", minIntervalMinutes: 60 },
      );
      return { ...base, failureStage: "RECORD", error };
    }
    base.recordId = record.id;

    // Dump
    let manifest: BackupManifest;
    const opened = deps.openDumpClient();
    try {
      const dump = await (deps.dumpImpl ?? createApplicationDump)({
        client: opened.client,
        root: deps.root,
        backupId,
        type: params.type,
        databaseHost: deps.databaseHost,
        gitCommit: deps.gitCommit,
        appVersion: deps.appVersion,
        models: deps.models,
        now,
      });
      manifest = dump.manifest;
    } catch (err) {
      await markFailed(deps.prisma, record.id, "DUMP", err, now());
      await sendBackupAlert(
        { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now },
        { kind: "BACKUP_FAILED", subject: `${params.type} backup failed while creating the SQL dump`, lines: [`Backup ${backupId}`, errorText(err)], relatedId: record.id },
      );
      return { ...base, status: "FAILED", failureStage: "DUMP", error: errorText(err) };
    } finally {
      await opened.dispose();
    }

    if (lockLost) {
      const err = new Error("Backup lock lease was lost during the dump.");
      await markFailed(deps.prisma, record.id, "LOCK", err, now());
      return { ...base, status: "FAILED", failureStage: "LOCK", error: err.message };
    }

    try {
      await deps.prisma.backupRecord.update({
        where: { id: record.id },
        data: {
          status: "VERIFYING",
          artifactFile: manifest.artifact.file,
          manifestFile: MANIFEST_FILENAME,
          artifactSizeBytes: manifest.artifact.sizeBytes,
          totalSizeKb: Math.ceil(manifest.artifact.sizeBytes / 1024),
          sha256: manifest.artifact.sha256,
          schemaFingerprint: manifest.schemaFingerprint,
          migrationsHead: manifest.migrations.head,
          migrationCount: manifest.migrations.count,
          tableCount: manifest.tables.length,
          totalRows: manifest.totalDataRows,
          rowCounts: Object.fromEntries(manifest.tables.map((t) => [t.name, t.dataRows])),
        },
      });
    } catch (err) {
      await markFailed(deps.prisma, record.id, "RECORD", err, now());
      return { ...base, status: "FAILED", failureStage: "RECORD", error: errorText(err) };
    }

    // Verify — against the values just recorded in the database (not only the manifest).
    let verification: VerificationResult;
    try {
      verification = await verifyBackup({
        root: deps.root,
        backupId,
        expected: { sha256: manifest.artifact.sha256, artifactSizeBytes: manifest.artifact.sizeBytes },
      });
    } catch (err) {
      await markFailed(deps.prisma, record.id, "VERIFY", err, now());
      return { ...base, status: "FAILED", failureStage: "VERIFY", error: errorText(err) };
    }
    const status = statusFromVerification(verification);
    const verifiedAt = now();
    await deps.prisma.backupRecord.update({
      where: { id: record.id },
      data: {
        status,
        verifiedAt,
        verificationDetails: JSON.parse(JSON.stringify(verification.checks)),
        recoverableAt: verification.recoverable ? verifiedAt : null,
        failureStage: verification.recoverable ? null : "VERIFY",
        errorMessage: verification.recoverable ? null : "Backup did not pass recoverability verification.",
        completedAt: verification.recoverable ? null : verifiedAt,
      },
    });
    if (!verification.recoverable) {
      await sendBackupAlert(
        { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now },
        {
          kind: "BACKUP_NOT_RECOVERABLE",
          subject: `${params.type} backup is NOT recoverable`,
          lines: [`Backup ${backupId}`, ...verification.checks.filter((c) => c.status === "FAIL").map((c) => `${c.check}: ${c.details}`)],
          relatedId: record.id,
        },
      );
      return { ...base, status, snapshotConsistent: verification.snapshotConsistent, failureStage: "VERIFY", error: "Backup did not pass recoverability verification." };
    }

    // Offsite
    const offsite = await uploadOffsiteForRecord(deps, record.id, backupId, manifest);

    await deps.prisma.backupRecord.update({ where: { id: record.id }, data: { completedAt: now() } });

    let retention: RetentionSummary | null = null;
    if (params.runRetention && readBackupConfig(deps.env).retentionEnabled) {
      retention = await applyRetentionJob(deps, { extraProtectedIds: [backupId, ...(params.protectedIds ?? [])] });
    }

    return { ...base, ok: true, status, recoverable: true, snapshotConsistent: true, offsiteStatus: offsite, retention };
  } finally {
    stopHeartbeat();
    await releaseJobLock(deps.prisma, LOCK_KEYS.backup, backupId).catch(() => undefined);
  }
}

async function uploadOffsiteForRecord(deps: BackupJobDeps, recordId: string, backupId: string, manifest: BackupManifest): Promise<OffsiteStatus> {
  const resolution = resolveOffsiteConfig(deps.env);
  if (resolution.state === "NOT_CONFIGURED" || resolution.state === "DISABLED") {
    const status: OffsiteStatus = resolution.state;
    await deps.prisma.backupRecord.update({ where: { id: recordId }, data: { offsiteStatus: status, offsiteError: null } });
    return status;
  }
  if (resolution.state === "INCOMPLETE" || !resolution.config) {
    const error = `Offsite configuration incomplete: ${resolution.issues.join(" ")}`;
    await deps.prisma.backupRecord.update({ where: { id: recordId }, data: { offsiteStatus: "FAILED", offsiteError: error } });
    await sendBackupAlert(
      { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
      { kind: "OFFSITE_FAILED", subject: "Offsite backup configuration is incomplete", lines: resolution.issues, dedupeKey: "OFFSITE_INCOMPLETE", minIntervalMinutes: 24 * 60 },
    );
    return "FAILED";
  }

  await deps.prisma.backupRecord.update({ where: { id: recordId }, data: { offsiteStatus: "PENDING", offsiteError: null } });
  const artifactPath = backupFilePath(deps.root, backupId, artifactFileName(backupId));
  const manifestPath = backupFilePath(deps.root, backupId, MANIFEST_FILENAME);
  const manifestBytes = fs.readFileSync(manifestPath);
  const remote = (deps.remoteFsFactory ?? createSftpRemoteFs)(resolution.config);
  const result = await uploadBackupOffsite({
    remote,
    config: resolution.config,
    backupId,
    files: [
      { localPath: artifactPath, sha256: manifest.artifact.sha256, sizeBytes: manifest.artifact.sizeBytes },
      { localPath: manifestPath, sha256: crypto.createHash("sha256").update(manifestBytes).digest("hex"), sizeBytes: manifestBytes.length },
    ],
  });
  const verified = result.status === "UPLOADED_VERIFIED";
  await deps.prisma.backupRecord.update({
    where: { id: recordId },
    data: {
      offsiteStatus: result.status,
      offsiteError: result.error,
      offsiteRemotePath: result.remoteDir,
      sftpUploaded: verified,
      sftpVerifiedAt: verified ? deps.now() : null,
    },
  });
  if (!verified) {
    await sendBackupAlert(
      { prisma: deps.prisma, mailer: deps.mailer, env: deps.env, now: deps.now },
      { kind: "OFFSITE_FAILED", subject: "Offsite copy of a backup failed", lines: [`Backup ${backupId}`, result.error ?? "unknown error"], relatedId: recordId },
    );
  }
  return result.status;
}

/** Re-verifies ONE backup by id. Never substitutes another backup. */
export async function verifyBackupRecordJob(
  deps: Pick<BackupJobDeps, "prisma" | "root" | "now">,
  backupRecordId: string,
): Promise<{ ok: boolean; status: BackupStatus | null; verification: VerificationResult | null; error: string | null }> {
  const record = await deps.prisma.backupRecord.findUnique({ where: { id: backupRecordId } });
  if (!record) return { ok: false, status: null, verification: null, error: "Backup record not found." };
  if (record.formatVersion == null || !isValidBackupId(record.timestampId)) {
    return { ok: false, status: record.status, verification: null, error: "Legacy backup (pre-v1, JSON-only pipeline) — not a recoverable application dump." };
  }
  if (record.localDeletedAt) {
    return { ok: false, status: record.status, verification: null, error: "Artifact was removed by retention; this backup can no longer be verified locally." };
  }
  const verification = await verifyBackup({
    root: deps.root,
    backupId: record.timestampId,
    expected: { sha256: record.sha256, artifactSizeBytes: record.artifactSizeBytes },
  });
  const trialFailed = lastTrialFailed(record.restoreTestDetails);
  const status = statusFromVerification(verification, record.status, { lastTrialFailed: trialFailed });
  const recoverable = (RECOVERABLE_BACKUP_STATUSES as readonly string[]).includes(status);
  const at = deps.now();
  await deps.prisma.backupRecord.update({
    where: { id: record.id },
    data: {
      status,
      verifiedAt: at,
      verificationDetails: JSON.parse(JSON.stringify(verification.checks)),
      recoverableAt: recoverable ? (record.recoverableAt ?? at) : null,
      failureStage: verification.recoverable ? (trialFailed ? "TRIAL_RESTORE" : null) : "VERIFY",
      errorMessage: verification.recoverable
        ? trialFailed
          ? "Latest trial restore failed; run a successful trial restore to make this backup RECOVERABLE again."
          : null
        : "Backup did not pass recoverability verification on re-verify.",
    },
  });
  const error = recoverable ? null : verification.recoverable ? "Latest trial restore failed." : "Verification failed.";
  return { ok: recoverable, status, verification, error };
}

/** Rolled-back trial restore of ONE recoverable backup into an isolated schema. */
export async function runRestoreTrialJob(
  deps: BackupJobDeps,
  backupRecordId: string,
): Promise<{ ok: boolean; report: TrialReport | null; error: string | null }> {
  const record = await deps.prisma.backupRecord.findUnique({ where: { id: backupRecordId } });
  if (!record) return { ok: false, report: null, error: "Backup record not found." };
  const verified = await verifyBackupRecordJob(deps, backupRecordId);
  // File-level verification must pass; a previously failed trial may be retried (that is how it recovers).
  if (!verified.verification?.recoverable || !verified.verification.manifest) return { ok: false, report: null, error: verified.error ?? "Backup is not recoverable." };

  const holder = `trial:${record.id}:${crypto.randomBytes(4).toString("hex")}`;
  if (!(await acquireJobLock(deps.prisma, LOCK_KEYS.restore, holder, 1800))) {
    return { ok: false, report: null, error: "A restore or trial restore is already running." };
  }
  const opened = deps.openDumpClient();
  try {
    const report = await (deps.trialImpl ?? restoreTrial)({
      client: opened.client,
      artifactPath: backupFilePath(deps.root, record.timestampId, artifactFileName(record.timestampId)),
      manifest: verified.verification.manifest,
    });
    const at = deps.now();
    await deps.prisma.backupRecord.update({
      where: { id: record.id },
      data: {
        status: statusAfterTrial(report.ok),
        recoverableAt: report.ok ? (record.recoverableAt ?? at) : null,
        failureStage: report.ok ? null : "TRIAL_RESTORE",
        errorMessage: report.ok ? null : `Trial restore failed: ${report.problems.join("; ").slice(0, 900)}`,
        restoreTestedAt: report.ok ? at : record.restoreTestedAt,
        restoreTestDetails: JSON.parse(JSON.stringify({ ...report, at: at.toISOString() })),
      },
    });
    return { ok: report.ok, report, error: report.ok ? null : report.problems.join("; ") };
  } finally {
    await opened.dispose();
    await releaseJobLock(deps.prisma, LOCK_KEYS.restore, holder).catch(() => undefined);
  }
}

/** Applies the conservative retention policy to v1 backup directories. */
export async function applyRetentionJob(
  deps: Pick<BackupJobDeps, "prisma" | "root" | "env" | "now" | "retentionPolicy">,
  options: { extraProtectedIds?: string[]; dryRun?: boolean } = {},
): Promise<RetentionSummary> {
  const records = await deps.prisma.backupRecord.findMany({
    where: { formatVersion: { not: null }, localDeletedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const restoreRefs = await deps.prisma.restoreRequest.findMany({
    where: {
      OR: [{ status: { in: [...RESTORE_ACTIVE_STATUSES, "UNKNOWN_RECOVERY_REQUIRED", "RESTORED_HEALTH_CHECK_FAILED"] } }, { createdAt: { gte: new Date(deps.now().getTime() - 7 * 86400000) } }],
    },
    select: { backupId: true, emergencyBackupId: true },
  });
  const idByRecord = new Map(records.map((r) => [r.id, r.timestampId]));
  const protectedIds = new Set<string>(options.extraProtectedIds ?? []);
  for (const ref of restoreRefs) {
    const target = idByRecord.get(ref.backupId);
    if (target) protectedIds.add(target);
    if (ref.emergencyBackupId && idByRecord.get(ref.emergencyBackupId)) protectedIds.add(idByRecord.get(ref.emergencyBackupId)!);
  }
  const lock = await deps.prisma.backupJobLock.findUnique({ where: { key: LOCK_KEYS.backup } });
  if (lock && lock.expiresAt.getTime() > deps.now().getTime() && isValidBackupId(lock.holder)) protectedIds.add(lock.holder);

  const offsiteConfigured = resolveOffsiteConfig(deps.env).state === "CONFIGURED";
  const candidates = records
    .filter((r) => isValidBackupId(r.timestampId))
    .map((r) => {
      let localPresent = false;
      try {
        localPresent = fs.existsSync(backupDirPath(deps.root, r.timestampId));
      } catch {
        localPresent = false;
      }
      return {
        id: r.timestampId,
        type: r.type,
        createdAt: r.createdAt,
        recoverable: (RECOVERABLE_BACKUP_STATUSES as readonly string[]).includes(r.status),
        offsiteVerified: r.offsiteStatus === "UPLOADED_VERIFIED",
        localPresent,
      };
    });

  const planned = planRetention({
    candidates,
    now: deps.now(),
    offsiteConfigured,
    protectedIds,
    policy: deps.retentionPolicy ?? DEFAULT_RETENTION_POLICY,
  });
  const summary: RetentionSummary = { planned, deleted: [], errors: [] };
  if (options.dryRun) return summary;

  for (const item of planned.delete) {
    try {
      // Only files the v1 pipeline created are removed; anything else in the directory makes this refuse.
      removeBackupDirectory(deps.root, item.id);
      await deps.prisma.backupRecord.update({
        where: { timestampId: item.id },
        data: { localDeletedAt: deps.now(), retentionNote: item.reason },
      });
      summary.deleted.push(item.id);
    } catch (err) {
      summary.errors.push({ id: item.id, error: errorText(err) });
    }
  }
  return summary;
}

/** Recomputes the artifact checksum (used before a restore to re-assert integrity at execution time). */
export async function artifactChecksum(root: string, backupId: string): Promise<string> {
  return sha256OfFile(backupFilePath(root, backupId, artifactFileName(backupId)));
}
