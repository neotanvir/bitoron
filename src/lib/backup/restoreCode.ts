import { randomInt, randomBytes, createHash, timingSafeEqual } from "crypto";

/**
 * One-time restore authorization codes. Pure functions — no Prisma/DB import
 * here on purpose, so this is trivially unit-testable and so the hashing
 * scheme can never accidentally depend on (or leak into) a live connection.
 *
 * The plaintext code is generated once, emailed, and then discarded — only
 * `sha256(code + salt)` is ever persisted (RestoreRequest.codeHash/codeSalt).
 * Never log, store, or return the plaintext code from anywhere except the
 * single call site that sends the email.
 */

export const RESTORE_CODE_LENGTH = 8;
export const RESTORE_CODE_TTL_MINUTES = 10;
export const RESTORE_CODE_MAX_ATTEMPTS = 3;

/** Cryptographically random 8-digit code, zero-padded (e.g. "00417293"). */
export function generateRestoreCode(): string {
  const n = randomInt(0, 10 ** RESTORE_CODE_LENGTH);
  return n.toString().padStart(RESTORE_CODE_LENGTH, "0");
}

/** Per-request random salt, hex-encoded. */
export function generateCodeSalt(): string {
  return randomBytes(16).toString("hex");
}

export function hashRestoreCode(code: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${code}`).digest("hex");
}

export function computeCodeExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + RESTORE_CODE_TTL_MINUTES * 60 * 1000);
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
 * Verifies a submitted code against stored state without ever branching on
 * timing of the comparison itself (constant-time digest compare). Callers
 * are responsible for incrementing/persisting `codeAttempts` and setting
 * `codeConsumedAt` on success — this function only decides the outcome so it
 * stays a pure function the tests can drive directly.
 */
export function verifyRestoreCode(
  submitted: string,
  state: CodeVerifyState,
  now: Date = new Date(),
): CodeVerifyResult {
  if (!state.codeHash || !state.codeSalt || !state.codeExpiresAt) {
    return { ok: false, reason: "NOT_REQUESTED" };
  }
  if (state.codeConsumedAt) {
    return { ok: false, reason: "ALREADY_CONSUMED" };
  }
  if (state.codeAttempts >= RESTORE_CODE_MAX_ATTEMPTS) {
    return { ok: false, reason: "TOO_MANY_ATTEMPTS" };
  }
  if (now.getTime() > state.codeExpiresAt.getTime()) {
    return { ok: false, reason: "EXPIRED" };
  }

  const submittedNormalized = submitted.trim();
  if (!/^\d{8}$/.test(submittedNormalized)) {
    return { ok: false, reason: "INVALID_CODE" };
  }

  const expected = Buffer.from(hashRestoreCode(submittedNormalized, state.codeSalt), "hex");
  const actual = Buffer.from(state.codeHash, "hex");
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);

  return matches ? { ok: true } : { ok: false, reason: "INVALID_CODE" };
}
