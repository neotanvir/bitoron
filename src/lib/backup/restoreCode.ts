import { randomInt, randomBytes, createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * One-time restore authorization codes. Pure functions — no Prisma/DB import,
 * so the scheme is unit-testable and can never leak into a live connection.
 *
 * The plaintext code is generated once, emailed, and discarded. Only a salted
 * hash is persisted, and the hash BINDS the code to its context:
 *
 *   sha256("v2" : salt : code : requestId : backupId : requestedBy : sessionBinding : operation)
 *
 * so a code is only valid for the request, backup, SUPER_ADMIN, session and
 * operation it was issued for. Changing any of them (e.g. a tampered backupId)
 * or presenting the code from another session makes verification fail. The
 * hash and salt are never returned to a client (see restoreDto.ts) and are
 * cleared once the code is consumed.
 */

export const RESTORE_CODE_LENGTH = 8;
export const RESTORE_CODE_TTL_MINUTES = 10;
export const RESTORE_CODE_MAX_ATTEMPTS = 3;
export const RESTORE_CODE_MAX_SENDS = 3;
export const RESTORE_CODE_RESEND_COOLDOWN_SECONDS = 60;
/** How long a PENDING_CODE request stays usable. */
export const RESTORE_REQUEST_TTL_MINUTES = 20;
/** How long a CODE_VERIFIED authorization may wait before it must be claimed. */
export const RESTORE_AUTHORIZATION_WINDOW_MINUTES = 10;
export const RESTORE_OPERATION = "RESTORE_APPLICATION_DATA";

/** Cryptographically random 8-digit code, zero-padded (e.g. "00417293"). */
export function generateRestoreCode(): string {
  const n = randomInt(0, 10 ** RESTORE_CODE_LENGTH);
  return n.toString().padStart(RESTORE_CODE_LENGTH, "0");
}

/** Per-code random salt, hex-encoded. */
export function generateCodeSalt(): string {
  return randomBytes(16).toString("hex");
}

export interface CodeBinding {
  requestId: string;
  backupId: string;
  requestedBy: string;
  sessionBinding: string;
  operation: string;
}

export function hashRestoreCode(code: string, salt: string, binding: CodeBinding): string {
  return createHash("sha256")
    .update(["v2", salt, code, binding.requestId, binding.backupId, binding.requestedBy, binding.sessionBinding, binding.operation].join(":"))
    .digest("hex");
}

/**
 * Non-reversible binding of a session id (HMAC with the server secret), so
 * the raw session id is never stored.
 */
export function computeSessionBinding(sessionId: string, secret: string): string {
  if (!sessionId) throw new Error("A session id is required to bind restore authorization.");
  if (!secret || secret.length < 16) throw new Error("A server secret of at least 16 characters is required to bind restore authorization.");
  return createHmac("sha256", secret).update(`restore-session:${sessionId}`).digest("hex");
}

export function computeCodeExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + RESTORE_CODE_TTL_MINUTES * 60 * 1000);
}

export function isWellFormedCode(submitted: string): boolean {
  return /^\d{8}$/.test(submitted.trim());
}

/** Constant-time comparison of a submitted code against the stored bound hash. */
export function restoreCodeMatches(submitted: string, salt: string, storedHash: string, binding: CodeBinding): boolean {
  const normalized = submitted.trim();
  if (!isWellFormedCode(normalized) || !/^[0-9a-f]{64}$/.test(storedHash)) return false;
  const expected = Buffer.from(hashRestoreCode(normalized, salt, binding), "hex");
  const actual = Buffer.from(storedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export interface CodeVerifyState {
  codeHash: string | null;
  codeSalt: string | null;
  codeExpiresAt: Date | null;
  codeAttempts: number;
  codeConsumedAt: Date | null;
}

export type CodeVerifyResult =
  | { ok: true }
  | { ok: false; reason: "NOT_REQUESTED" | "ALREADY_CONSUMED" | "EXPIRED" | "TOO_MANY_ATTEMPTS" | "INVALID_CODE" };

/**
 * Pure decision over a state snapshot (used by tests and for diagnostics).
 * The database flow in restoreFlow.ts consumes attempts atomically BEFORE
 * comparing, so concurrent guesses cannot exceed the attempt limit.
 */
export function verifyRestoreCode(
  submitted: string,
  state: CodeVerifyState,
  binding: CodeBinding,
  now: Date = new Date(),
): CodeVerifyResult {
  if (!state.codeHash || !state.codeSalt || !state.codeExpiresAt) return { ok: false, reason: "NOT_REQUESTED" };
  if (state.codeConsumedAt) return { ok: false, reason: "ALREADY_CONSUMED" };
  if (state.codeAttempts >= RESTORE_CODE_MAX_ATTEMPTS) return { ok: false, reason: "TOO_MANY_ATTEMPTS" };
  if (now.getTime() > state.codeExpiresAt.getTime()) return { ok: false, reason: "EXPIRED" };
  return restoreCodeMatches(submitted, state.codeSalt, state.codeHash, binding) ? { ok: true } : { ok: false, reason: "INVALID_CODE" };
}
