import type { BackupRecord, RestoreRequest } from "@prisma/client";

/**
 * Client-facing views of backup/restore records. EVERYTHING returned by a
 * server action or API route goes through these whitelists — never a raw
 * Prisma row. In particular codeHash, codeSalt and sessionBinding can never
 * reach a browser (a salted 8-digit code hash is brute-forceable offline in
 * about a second).
 */

export const RESTORE_ACTIVE_STATUSES = [
  "PENDING_CODE",
  "CODE_VERIFIED",
  "EXECUTION_CLAIMED",
  "EMERGENCY_BACKUP_RUNNING",
  "EMERGENCY_BACKUP_VERIFIED",
  "RESTORING",
  "POST_CHECKS",
] as const;

export const RESTORE_EXECUTING_STATUSES = [
  "EXECUTION_CLAIMED",
  "EMERGENCY_BACKUP_RUNNING",
  "EMERGENCY_BACKUP_VERIFIED",
  "RESTORING",
  "POST_CHECKS",
] as const;

export const RECOVERABLE_BACKUP_STATUSES = ["RECOVERABLE", "RESTORE_TESTED"] as const;

export interface RestoreRequestDTO {
  id: string;
  backupId: string;
  status: RestoreRequest["status"];
  operation: string;
  requestedBy: string;
  codeSent: boolean;
  codeSendCount: number;
  codeExpiresAt: string | null;
  codeAttempts: number;
  expiresAt: string | null;
  authorizedUntil: string | null;
  emergencyBackupId: string | null;
  healthChecks: unknown;
  failureReason: string | null;
  failureStage: string | null;
  restoreCommitted: boolean;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function toRestoreRequestDTO(r: RestoreRequest): RestoreRequestDTO {
  return {
    id: r.id,
    backupId: r.backupId,
    status: r.status,
    operation: r.operation,
    requestedBy: r.requestedBy,
    codeSent: r.codeSendCount > 0,
    codeSendCount: r.codeSendCount,
    codeExpiresAt: iso(r.codeExpiresAt),
    codeAttempts: r.codeAttempts,
    expiresAt: iso(r.expiresAt),
    authorizedUntil: iso(r.authorizedUntil),
    emergencyBackupId: r.emergencyBackupId,
    healthChecks: r.healthChecks ?? null,
    failureReason: r.failureReason,
    failureStage: r.failureStage,
    restoreCommitted: Boolean(r.restoreCommittedAt),
    startedAt: iso(r.startedAt),
    completedAt: iso(r.completedAt),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export type RecoveryState = "RECOVERABLE" | "RESTORE_TESTED" | "NOT_RECOVERABLE" | "IN_PROGRESS" | "FAILED" | "LEGACY_NOT_RECOVERABLE";

export interface BackupRecordDTO {
  id: string;
  backupId: string;
  type: BackupRecord["type"];
  status: BackupRecord["status"];
  recoveryState: RecoveryState;
  legacy: boolean;
  createdAt: string;
  completedAt: string | null;
  gitCommit: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  sqlArtifact: boolean;
  manifest: boolean;
  integrityVerified: boolean;
  recoverable: boolean;
  restoreTested: boolean;
  /** Integrity-verified backup demoted by a failed trial restore; a new trial may re-promote it. */
  trialFailed: boolean;
  restoreTestedAt: string | null;
  verifiedAt: string | null;
  offsiteStatus: BackupRecord["offsiteStatus"];
  offsiteError: string | null;
  migrationsHead: string | null;
  migrationCount: number | null;
  tableCount: number | null;
  totalRows: number | null;
  failureStage: string | null;
  errorMessage: string | null;
  localDeleted: boolean;
  retentionNote: string | null;
  verificationChecks: Array<{ check: string; status: string; details: string }>;
}

/** True when the record's most recent trial restore report says it failed. */
export function lastTrialFailed(restoreTestDetails: unknown): boolean {
  return typeof restoreTestDetails === "object" && restoreTestDetails !== null && (restoreTestDetails as { ok?: unknown }).ok === false;
}

function asChecks(value: unknown): BackupRecordDTO["verificationChecks"] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((c): c is { check: string; status: string; details: string } => !!c && typeof c === "object" && "check" in c && "status" in c)
    .map((c) => ({ check: String(c.check), status: String(c.status), details: String(c.details ?? "") }));
}

export function toBackupRecordDTO(r: BackupRecord): BackupRecordDTO {
  const legacy = r.formatVersion == null;
  const recoverable = !legacy && (RECOVERABLE_BACKUP_STATUSES as readonly string[]).includes(r.status) && !r.localDeletedAt;
  let recoveryState: RecoveryState;
  if (legacy) recoveryState = "LEGACY_NOT_RECOVERABLE";
  else if (r.status === "RESTORE_TESTED" && recoverable) recoveryState = "RESTORE_TESTED";
  else if (recoverable) recoveryState = "RECOVERABLE";
  else if (r.status === "CREATED" || r.status === "VERIFYING") recoveryState = "IN_PROGRESS";
  else if (r.status === "FAILED") recoveryState = "FAILED";
  else recoveryState = "NOT_RECOVERABLE";

  return {
    id: r.id,
    backupId: r.timestampId,
    type: r.type,
    status: r.status,
    recoveryState,
    legacy,
    createdAt: r.createdAt.toISOString(),
    completedAt: iso(r.completedAt),
    gitCommit: r.gitCommit,
    sizeBytes: r.artifactSizeBytes ?? (r.totalSizeKb != null ? r.totalSizeKb * 1024 : null),
    sha256: r.sha256,
    sqlArtifact: legacy ? Boolean(r.compressedSqlBackupFile || r.sqlBackupFile) : Boolean(r.artifactFile) && !r.localDeletedAt,
    manifest: legacy ? Boolean(r.jsonBackupFile) : Boolean(r.manifestFile) && !r.localDeletedAt,
    integrityVerified: !legacy && ["VERIFIED", "RECOVERABLE", "RESTORE_TESTED"].includes(r.status),
    recoverable,
    restoreTested: !legacy && r.status === "RESTORE_TESTED",
    trialFailed: !legacy && !r.localDeletedAt && r.status === "VERIFIED" && lastTrialFailed(r.restoreTestDetails),
    restoreTestedAt: iso(r.restoreTestedAt),
    verifiedAt: iso(r.verifiedAt),
    offsiteStatus: r.offsiteStatus,
    offsiteError: r.offsiteError,
    migrationsHead: r.migrationsHead,
    migrationCount: r.migrationCount,
    tableCount: r.tableCount,
    totalRows: r.totalRows,
    failureStage: r.failureStage,
    errorMessage: r.errorMessage,
    localDeleted: Boolean(r.localDeletedAt),
    retentionNote: r.retentionNote,
    verificationChecks: asChecks(r.verificationDetails),
  };
}
