"use server";

import { revalidatePath } from "next/cache";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { BackupAuthorizationError, requireSuperAdmin } from "@/lib/backup/authz";
import { runBackupJob, runRestoreTrialJob, verifyBackupRecordJob } from "@/lib/backup/backupJob";
import { readBackupConfig } from "@/lib/backup/config";
import { getBackupCenterState, type BackupCenterState } from "@/lib/backup/monitoring";
import {
  abortRestoreRequest,
  claimRestoreExecution,
  createRestoreRequest,
  getActiveRestoreOverview,
  getRestoreRequestForActor,
  sendRestoreCode,
  startRestoreExecutor,
  verifyRestoreCodeForRequest,
} from "@/lib/backup/restoreFlow";
import type { RestoreRequestDTO } from "@/lib/backup/restoreDto";
import type { RestoreLogEntry } from "@/lib/backup/restoreLog";
import { sanitizeRestoreErrorMessage } from "@/lib/backup/sanitizeError";
import { buildBackupJobDeps, buildRestoreFlowDeps } from "@/lib/backup/serverDeps";

/**
 * Backup & Recovery Center server actions.
 *
 * EVERY action starts with `await requireSuperAdmin()` — identity from the
 * verified session, role from the database — before touching the database,
 * the filesystem, or any other argument. Actions only ever return sanitized
 * DTOs (lib/backup/restoreDto.ts): code hashes, salts, session bindings,
 * connection strings and credentials can never reach the browser.
 */

type ActionError = { success: false; error: string };

function toActionError(err: unknown, fallback: string): ActionError {
  if (err instanceof BackupAuthorizationError) return { success: false, error: "Not authorized." };
  const message = sanitizeRestoreErrorMessage(err);
  console.error(`[backupActions] ${fallback}:`, message);
  return { success: false, error: fallback };
}

function safeRevalidate(): void {
  try {
    revalidatePath("/admin/backup-recovery");
  } catch {
    // outside a Next.js request (tests/CLI)
  }
}

async function audit(actorId: string, action: string, targetType: string, targetId: string, details?: Record<string, unknown>): Promise<void> {
  try {
    await AuditLogService.logAction({ actorId, action, targetType, targetId, details });
  } catch {
    // AuditLog must never block a backup/restore action; the restore file log is canonical.
  }
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

export async function getBackupCenterStateAction(): Promise<{ success: true; data: BackupCenterState } | ActionError> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildBackupJobDeps();
    const data = await getBackupCenterState({ prisma: deps.prisma, env: deps.env, now: deps.now, root: deps.root, actorId: actor.id });
    return { success: true, data };
  } catch (err) {
    return toActionError(err, "Failed to load backup status.");
  }
}

export async function getActiveRestoreAction(): Promise<
  { success: true; data: { mine: RestoreRequestDTO | null; other: { status: string; createdAt: string } | null } } | ActionError
> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    return { success: true, data: await getActiveRestoreOverview(deps, actor) };
  } catch (err) {
    return toActionError(err, "Failed to load active restore.");
  }
}

export async function getRestoreStatusAction(
  requestId: string,
): Promise<{ success: true; data: { request: RestoreRequestDTO; log: RestoreLogEntry[] } } | ActionError> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    const r = await getRestoreRequestForActor(deps, actor, String(requestId));
    if (!r.ok) return { success: false, error: r.message };
    return { success: true, data: { request: r.request, log: r.log } };
  } catch (err) {
    return toActionError(err, "Failed to load restore status.");
  }
}

// ---------------------------------------------------------------------------
// Backup / verify / trial
// ---------------------------------------------------------------------------

export async function createManualBackupAction(): Promise<
  { success: true; backupId: string; recoverable: true; offsiteStatus: string | null } | (ActionError & { busy?: boolean; backupId?: string | null })
> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildBackupJobDeps();
    const result = await runBackupJob(deps, { type: "MANUAL", createdBy: actor.id, runRetention: false });
    await audit(actor.id, result.ok ? "BACKUP_CREATED" : result.busy ? "BACKUP_REJECTED_BUSY" : "BACKUP_FAILED", "BackupRecord", result.recordId ?? "none", {
      backupId: result.backupId,
      status: result.status,
      failureStage: result.failureStage,
    });
    safeRevalidate();
    if (result.ok && result.backupId) return { success: true, backupId: result.backupId, recoverable: true, offsiteStatus: result.offsiteStatus };
    return {
      success: false,
      busy: result.busy,
      backupId: result.backupId,
      error: result.busy ? "Another backup is already running." : `Backup is NOT recoverable (${result.failureStage ?? "unknown stage"}): ${result.error ?? "see history"}`,
    };
  } catch (err) {
    return toActionError(err, "Backup failed unexpectedly.");
  }
}

export async function verifyBackupAction(backupRecordId: string): Promise<
  { success: true; recoverable: boolean; status: string | null; checks: Array<{ check: string; status: string; details: string }> } | ActionError
> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildBackupJobDeps();
    const result = await verifyBackupRecordJob(deps, String(backupRecordId));
    await audit(actor.id, "BACKUP_VERIFIED", "BackupRecord", String(backupRecordId), { recoverable: result.ok, status: result.status });
    safeRevalidate();
    if (!result.verification) return { success: false, error: result.error ?? "Verification could not run." };
    return { success: true, recoverable: result.ok, status: result.status, checks: result.verification.checks };
  } catch (err) {
    return toActionError(err, "Verification failed unexpectedly.");
  }
}

export async function runRestoreTrialAction(backupRecordId: string): Promise<
  { success: true; ok: boolean; problems: string[]; tables: number; dataRows: number } | ActionError
> {
  try {
    const actor = await requireSuperAdmin();
    if (!readBackupConfig().trialEnabled) return { success: false, error: "Trial restores are disabled (BACKUP_RESTORE_TRIAL_ENABLED is not \"true\")." };
    const deps = buildBackupJobDeps();
    const result = await runRestoreTrialJob(deps, String(backupRecordId));
    await audit(actor.id, "BACKUP_RESTORE_TRIAL", "BackupRecord", String(backupRecordId), { ok: result.ok });
    safeRevalidate();
    if (!result.report) return { success: false, error: result.error ?? "Trial restore could not run." };
    return { success: true, ok: result.ok, problems: result.report.problems, tables: result.report.tables, dataRows: result.report.dataRows };
  } catch (err) {
    return toActionError(err, "Trial restore failed unexpectedly.");
  }
}

// ---------------------------------------------------------------------------
// Restore flow
// ---------------------------------------------------------------------------

type RestoreActionResult = { success: true; request: RestoreRequestDTO } | (ActionError & { reason?: string });

export async function requestRestoreAction(backupRecordId: string): Promise<RestoreActionResult> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    const created = await createRestoreRequest(deps, actor, String(backupRecordId));
    if (!created.ok) return { success: false, error: created.message, reason: created.reason };
    await audit(actor.id, "RESTORE_REQUESTED", "RestoreRequest", created.request.id, { backupRecordId });
    const sent = await sendRestoreCode(deps, actor, created.request.id);
    if (!sent.ok) return { success: false, error: sent.message, reason: sent.reason };
    await audit(actor.id, "RESTORE_CODE_SENT", "RestoreRequest", created.request.id);
    safeRevalidate();
    return { success: true, request: sent.request };
  } catch (err) {
    return toActionError(err, "Failed to start restore request.");
  }
}

export async function resendRestoreCodeAction(requestId: string): Promise<RestoreActionResult> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    const sent = await sendRestoreCode(deps, actor, String(requestId));
    if (!sent.ok) return { success: false, error: sent.message, reason: sent.reason };
    await audit(actor.id, "RESTORE_CODE_SENT", "RestoreRequest", String(requestId), { resend: true });
    return { success: true, request: sent.request };
  } catch (err) {
    return toActionError(err, "Failed to resend the authorization code.");
  }
}

export async function verifyRestoreCodeAction(requestId: string, code: string): Promise<RestoreActionResult> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    const r = await verifyRestoreCodeForRequest(deps, actor, String(requestId), String(code ?? ""));
    await audit(actor.id, r.ok ? "RESTORE_CODE_VERIFIED" : "RESTORE_CODE_REJECTED", "RestoreRequest", String(requestId), r.ok ? undefined : { reason: r.reason });
    if (!r.ok) return { success: false, error: r.message, reason: r.reason };
    return { success: true, request: r.request };
  } catch (err) {
    return toActionError(err, "Code verification failed unexpectedly.");
  }
}

export async function abortRestoreAction(requestId: string): Promise<{ success: true } | (ActionError & { reason?: string })> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    const r = await abortRestoreRequest(deps, actor, String(requestId));
    if (!r.ok) return { success: false, error: r.message, reason: r.reason };
    await audit(actor.id, "RESTORE_ABORTED", "RestoreRequest", String(requestId));
    safeRevalidate();
    return { success: true };
  } catch (err) {
    return toActionError(err, "Failed to cancel the restore request.");
  }
}

/**
 * Atomically claims the authorized request for execution (exactly once) and
 * starts the executor in this server process. Returns immediately; the UI
 * polls getRestoreStatusAction.
 */
export async function beginRestoreAction(requestId: string): Promise<RestoreActionResult> {
  try {
    const actor = await requireSuperAdmin();
    const deps = buildRestoreFlowDeps();
    const claimed = await claimRestoreExecution(deps, actor, String(requestId));
    if (!claimed.ok) return { success: false, error: claimed.message, reason: claimed.reason };
    await audit(actor.id, "RESTORE_EXECUTION_CLAIMED", "RestoreRequest", String(requestId));
    startRestoreExecutor(deps, String(requestId));
    safeRevalidate();
    return { success: true, request: claimed.request };
  } catch (err) {
    return toActionError(err, "Failed to start the restore.");
  }
}
