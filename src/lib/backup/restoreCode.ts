import { randomInt, randomBytes, createHmac, timingSafeEqual } from "crypto";
import { RESTORE_CODE_LENGTH, RESTORE_CODE_MAX_ATTEMPTS, RESTORE_CODE_TTL_MINUTES } from "./restoreLimits";

export {
  RESTORE_AUTHORIZATION_WINDOW_MINUTES,
  RESTORE_CODE_LENGTH,
  RESTORE_CODE_MAX_ATTEMPTS,
  RESTORE_CODE_MAX_SENDS,
  RESTORE_CODE_RESEND_COOLDOWN_SECONDS,
  RESTORE_CODE_TTL_MINUTES,
  RESTORE_OPERATION,
  RESTORE_REQUEST_TTL_MINUTES,
  RESTORE_SESSION_MAX_AGE_MINUTES_DEFAULT,
} from "./restoreLimits";

/**
 * One-time restore authorization codes. Pure functions — no Prisma/DB import,
 * so the scheme is unit-testable and can never leak into a live connection.
 *
 * The plaintext code is generated once, emailed, and discarded. Only a keyed
 * hash is persisted (v3):
 *
 *   HMAC-SHA256(codeKey, "v3" : salt : code : requestId : backupId : requestedBy : sessionBinding : operation)
 *
 * `codeKey` is derived from the server secret (BETTER_AUTH_SECRET) and never
 * stored, so a leaked RestoreRequest row cannot be brute-forced offline (the
 * code space is small; a salt alone would not prevent that). The message also
 * BINDS the code to its request, backup, SUPER_ADMIN, session and operation:
 * changing any of them, or presenting the code from another session, fails.
 * The hash and salt are never returned to a client (see restoreDto.ts) and are
 * cleared once the code is consumed.
 */

export const RESTORE_CODE_HASH_VERSION = "v3";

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

/** Derives the code-hashing key from the server secret (domain-separated from the session binding). */
export function deriveRestoreCodeKey(secret: string): Buffer {
  if (!secret || secret.length < 16) throw new Error("A server secret of at least 16 characters is required to protect restore codes.");
  return createHmac("sha256", secret).update("bitoron-restore-code-key:v3").digest();
}

export function hashRestoreCode(code: string, salt: string, binding: CodeBinding, key: Buffer): string {
  return createHmac("sha256", key)
    .update([RESTORE_CODE_HASH_VERSION, salt, code, binding.requestId, binding.backupId, binding.requestedBy, binding.sessionBinding, binding.operation].join(":"))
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

const WELL_FORMED_CODE = new RegExp(`^\\d{${RESTORE_CODE_LENGTH}}$`);

export function isWellFormedCode(submitted: string): boolean {
  return WELL_FORMED_CODE.test(submitted.trim());
}

/** Constant-time comparison of a submitted code against the stored keyed hash. */
export function restoreCodeMatches(submitted: string, salt: string, storedHash: string, binding: CodeBinding, key: Buffer): boolean {
  const normalized = submitted.trim();
  if (!isWellFormedCode(normalized) || !/^[0-9a-f]{64}$/.test(storedHash)) return false;
  const expected = Buffer.from(hashRestoreCode(normalized, salt, binding, key), "hex");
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
  key: Buffer,
  now: Date = new Date(),
): CodeVerifyResult {
  if (!state.codeHash || !state.codeSalt || !state.codeExpiresAt) return { ok: false, reason: "NOT_REQUESTED" };
  if (state.codeConsumedAt) return { ok: false, reason: "ALREADY_CONSUMED" };
  if (state.codeAttempts >= RESTORE_CODE_MAX_ATTEMPTS) return { ok: false, reason: "TOO_MANY_ATTEMPTS" };
  if (now.getTime() > state.codeExpiresAt.getTime()) return { ok: false, reason: "EXPIRED" };
  return restoreCodeMatches(submitted, state.codeSalt, state.codeHash, binding, key) ? { ok: true } : { ok: false, reason: "INVALID_CODE" };
}
