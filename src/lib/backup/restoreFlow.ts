import "server-only";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email/service";
import {
  generateRestoreCode,
  generateCodeSalt,
  hashRestoreCode,
  computeCodeExpiry,
  verifyRestoreCode,
  RESTORE_CODE_MAX_ATTEMPTS,
} from "./restoreCode";
import { appendRestoreLogEntry } from "./restoreLog";
import { checkRateLimit } from "@/lib/rateLimit";
import type { RestoreRequest } from "@prisma/client";

/**
 * Restore state machine — shared between backupActions.ts (request/code
 * steps, safe inside a normal server-action request) and
 * scripts/db-restore.ts (the emergency-backup→restore→health-check
 * sequence, which must run detached — see that file's header for why).
 * Keeping both callers on these same functions means the state transitions
 * can't diverge between "what the UI thinks happens" and "what actually
 * happens".
 *
 * Every function re-checks the request's current status from the database
 * before acting — never trust a caller's claim about what state a request
 * is in. This is what makes "restore executor refuses non-CODE_VERIFIED
 * requests, re-checked server-side at spawn" (plan §2.7/2.8) actually true.
 */

const RESTORE_CODE_RATE_LIMIT = { window: 600, max: 3 }; // 3 per 10 minutes per requester

export type RequestRestoreResult =
  | { ok: true; requestId: string }
  | { ok: false; reason: "RATE_LIMITED" | "BACKUP_NOT_FOUND" | "BACKUP_NOT_VERIFIED" | "ACTIVE_REQUEST_EXISTS" };

/** Step 1: SUPER_ADMIN selects a backup and requests a restore — creates the request, does NOT yet send a code (see requestCode). */
export async function createRestoreRequest(params: {
  backupId: string;
  requestedBy: string;
}): Promise<RequestRestoreResult> {
  const backup = await prisma.backupRecord.findUnique({ where: { id: params.backupId } });
  if (!backup) return { ok: false, reason: "BACKUP_NOT_FOUND" };
  if (backup.status !== "COMPLETED") return { ok: false, reason: "BACKUP_NOT_VERIFIED" };

  const active = await prisma.restoreRequest.findFirst({
    where: {
      status: { in: ["PENDING_CODE", "CODE_VERIFIED", "EMERGENCY_BACKUP_RUNNING", "EMERGENCY_BACKUP_VERIFIED", "RESTORING", "POST_CHECKS"] },
    },
  });
  if (active) return { ok: false, reason: "ACTIVE_REQUEST_EXISTS" };

  const request = await prisma.restoreRequest.create({
    data: { backupId: params.backupId, requestedBy: params.requestedBy, status: "PENDING_CODE" },
  });

  appendRestoreLogEntry({
    requestId: request.id,
    timestamp: new Date().toISOString(),
    event: "REQUEST_CREATED",
    requestingSuperAdminId: params.requestedBy,
    selectedBackupId: backup.id,
    selectedBackupTimestampId: backup.timestampId,
    selectedBackupSha256: backup.sha256,
  });

  return { ok: true, requestId: request.id };
}

export type SendCodeResult = { ok: true } | { ok: false; reason: "RATE_LIMITED" | "REQUEST_NOT_FOUND" | "WRONG_STATE" | "EMAIL_SEND_FAILED" };

/** Step 2: generate + hash + email the one-time code. Rate-limited per requester (reuses the app's own in-process limiter). */
export async function sendRestoreCode(params: {
  requestId: string;
  requestedByEmail: string;
}): Promise<SendCodeResult> {
  const decision = checkRateLimit(`restore-code:${params.requestId.slice(0, 8)}:${params.requestedByEmail}`, RESTORE_CODE_RATE_LIMIT);
  if (!decision.allowed) return { ok: false, reason: "RATE_LIMITED" };

  const request = await prisma.restoreRequest.findUnique({ where: { id: params.requestId } });
  if (!request) return { ok: false, reason: "REQUEST_NOT_FOUND" };
  if (request.status !== "PENDING_CODE") return { ok: false, reason: "WRONG_STATE" };

  const code = generateRestoreCode();
  const salt = generateCodeSalt();
  const codeHash = hashRestoreCode(code, salt);
  const codeExpiresAt = computeCodeExpiry();

  await prisma.restoreRequest.update({
    where: { id: request.id },
    data: { codeHash, codeSalt: salt, codeExpiresAt, codeAttempts: 0, codeConsumedAt: null },
  });

  const emailResult = await sendEmail({
    to: params.requestedByEmail,
    sender: "system",
    template: "restore-authorization-code",
    subject: "Bitoron.bd — Database Restore Authorization Code",
    html: `<p>A database restore was requested for Bitoron.bd.</p><p>Authorization code (expires in 10 minutes, single use):</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;">${code}</p><p>If you did not request this, ignore this email — the restore cannot proceed without this code, and the request expires automatically.</p>`,
    text: `A database restore was requested for Bitoron.bd. Authorization code (expires in 10 minutes, single use): ${code}. If you did not request this, ignore this email.`,
    relatedType: "RestoreRequest",
    relatedId: request.id,
  });

  appendRestoreLogEntry({
    requestId: request.id,
    timestamp: new Date().toISOString(),
    event: "CODE_SENT",
    requestingSuperAdminId: request.requestedBy,
    requestingSuperAdminEmail: params.requestedByEmail,
    details: { emailSent: emailResult.success },
  });

  if (!emailResult.success) return { ok: false, reason: "EMAIL_SEND_FAILED" };
  return { ok: true };
}

export type VerifyCodeResult =
  | { ok: true }
  | { ok: false; reason: "REQUEST_NOT_FOUND" | "WRONG_STATE" | "NOT_REQUESTED" | "ALREADY_CONSUMED" | "EXPIRED" | "TOO_MANY_ATTEMPTS" | "INVALID_CODE" };

/** Step 3: verify the submitted code. Three failed attempts aborts the whole request (not just the code). */
export async function verifyRestoreRequestCode(params: { requestId: string; submittedCode: string }): Promise<VerifyCodeResult> {
  const request = await prisma.restoreRequest.findUnique({ where: { id: params.requestId } });
  if (!request) return { ok: false, reason: "REQUEST_NOT_FOUND" };
  if (request.status !== "PENDING_CODE") return { ok: false, reason: "WRONG_STATE" };

  const result = verifyRestoreCode(params.submittedCode, {
    codeHash: request.codeHash,
    codeSalt: request.codeSalt,
    codeExpiresAt: request.codeExpiresAt,
    codeAttempts: request.codeAttempts,
    codeConsumedAt: request.codeConsumedAt,
  });

  if (result.ok) {
    await prisma.restoreRequest.update({
      where: { id: request.id },
      data: { status: "CODE_VERIFIED", codeConsumedAt: new Date() },
    });
    appendRestoreLogEntry({
      requestId: request.id,
      timestamp: new Date().toISOString(),
      event: "CODE_VERIFIED",
      requestingSuperAdminId: request.requestedBy,
    });
    return { ok: true };
  }

  const attempts = request.codeAttempts + 1;
  const aborted = attempts >= RESTORE_CODE_MAX_ATTEMPTS;
  await prisma.restoreRequest.update({
    where: { id: request.id },
    data: {
      codeAttempts: attempts,
      status: aborted ? "ABORTED" : "PENDING_CODE",
      failureReason: aborted ? "Too many failed authorization code attempts." : undefined,
    },
  });
  appendRestoreLogEntry({
    requestId: request.id,
    timestamp: new Date().toISOString(),
    event: aborted ? "CODE_ABORTED_TOO_MANY_ATTEMPTS" : "CODE_FAILED",
    requestingSuperAdminId: request.requestedBy,
    details: { reason: result.reason, attempts },
  });

  return aborted ? { ok: false, reason: "TOO_MANY_ATTEMPTS" } : result;
}

/** Cancels a request that hasn't progressed past code verification yet — SUPER_ADMIN changed their mind. */
export async function abortRestoreRequest(requestId: string, reason: string) {
  const request = await prisma.restoreRequest.findUnique({ where: { id: requestId } });
  if (!request) return { ok: false as const, reason: "REQUEST_NOT_FOUND" as const };
  if (!["PENDING_CODE", "CODE_VERIFIED"].includes(request.status)) {
    return { ok: false as const, reason: "WRONG_STATE" as const };
  }
  await prisma.restoreRequest.update({ where: { id: requestId }, data: { status: "ABORTED", failureReason: reason } });
  return { ok: true as const };
}

/**
 * Server-side re-check used by the detached executor (scripts/db-restore.ts)
 * before it does anything destructive. Never trust the spawn arguments alone
 * — re-read the request from the database at execution time, since time may
 * have passed between "spawn" and "the process actually starts running".
 */
export async function assertRequestReadyForExecution(requestId: string): Promise<RestoreRequest> {
  const request = await prisma.restoreRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new Error(`Restore request ${requestId} not found.`);
  if (request.status !== "CODE_VERIFIED") {
    throw new Error(`Restore request ${requestId} is not CODE_VERIFIED (current: ${request.status}) — refusing to execute.`);
  }
  return request;
}
