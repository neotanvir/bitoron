import assert from "node:assert";
import type { RestoreRequest } from "@prisma/client";
import {
  RESTORE_CODE_LENGTH,
  RESTORE_CODE_MAX_ATTEMPTS,
  computeCodeExpiry,
  computeSessionBinding,
  generateCodeSalt,
  generateRestoreCode,
  hashRestoreCode,
  restoreCodeMatches,
  verifyRestoreCode,
  type CodeBinding,
  type CodeVerifyState,
} from "./restoreCode";
import { toRestoreRequestDTO } from "./restoreDto";

/**
 * Restore authorization code: generation, context binding, expiry,
 * single use, attempt limit, and the guarantee that hash/salt/session binding
 * never reach a client-facing DTO.
 */
export function runRestoreCodeTests() {
  console.log("=== RESTORE AUTHORIZATION CODE TESTS ===");
  const secret = "test-secret-with-sufficient-length";
  const binding: CodeBinding = {
    requestId: "req_1",
    backupId: "rec_1",
    requestedBy: "user_super_1",
    sessionBinding: computeSessionBinding("session_1", secret),
    operation: "RESTORE_APPLICATION_DATA",
  };
  const fresh = (code: string, salt: string, overrides: Partial<CodeVerifyState> = {}): CodeVerifyState => ({
    codeHash: hashRestoreCode(code, salt, binding),
    codeSalt: salt,
    codeExpiresAt: computeCodeExpiry(new Date("2026-09-15T10:00:00Z")),
    codeAttempts: 0,
    codeConsumedAt: null,
    ...overrides,
  });
  const at = new Date("2026-09-15T10:05:00Z");

  // 1. Well-formed, random codes
  {
    const codes = new Set(Array.from({ length: 300 }, generateRestoreCode));
    for (const c of codes) assert.match(c, new RegExp(`^\\d{${RESTORE_CODE_LENGTH}}$`));
    assert.ok(codes.size > 290, "codes are not repeating");
    console.log("  ✅ PASS: 1. codes are 8 random digits");
  }

  // 2. Correct code, same context → valid
  {
    const code = generateRestoreCode();
    const salt = generateCodeSalt();
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt), binding, at), { ok: true });
    console.log("  ✅ PASS: 2. correct code verifies in its own context");
  }

  // 3. Binding: requester, session, request, backup and operation are all part of the hash
  {
    const code = "12345678";
    const salt = generateCodeSalt();
    const hash = hashRestoreCode(code, salt, binding);
    const variants: Array<[string, CodeBinding]> = [
      ["another SUPER_ADMIN", { ...binding, requestedBy: "user_super_2" }],
      ["another session", { ...binding, sessionBinding: computeSessionBinding("session_2", secret) }],
      ["another request", { ...binding, requestId: "req_2" }],
      ["another backup (tampered backupId)", { ...binding, backupId: "rec_2" }],
      ["another operation", { ...binding, operation: "SOMETHING_ELSE" }],
    ];
    for (const [label, other] of variants) {
      assert.strictEqual(restoreCodeMatches(code, salt, hash, other), false, `code must not verify for ${label}`);
    }
    assert.strictEqual(restoreCodeMatches(code, salt, hash, binding), true);
    assert.notStrictEqual(computeSessionBinding("session_1", secret), "session_1", "raw session id is never the stored binding");
    assert.throws(() => computeSessionBinding("s", "short"));
    console.log("  ✅ PASS: 3. code is bound to requester, session, request, backup and operation");
  }

  // 4. Expiry, single use (replay), attempt limit, malformed input
  {
    const code = "87654321";
    const salt = generateCodeSalt();
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt), binding, new Date("2026-09-15T10:11:00Z")), { ok: false, reason: "EXPIRED" });
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeConsumedAt: at }), binding, at), { ok: false, reason: "ALREADY_CONSUMED" });
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeAttempts: RESTORE_CODE_MAX_ATTEMPTS }), binding, at), { ok: false, reason: "TOO_MANY_ATTEMPTS" });
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeHash: null }), binding, at), { ok: false, reason: "NOT_REQUESTED" });
    for (const bad of ["", "1234567", "123456789", "abcdefgh", "1234 5678"]) {
      assert.deepStrictEqual(verifyRestoreCode(bad, fresh(code, salt), binding, at), { ok: false, reason: "INVALID_CODE" });
    }
    console.log("  ✅ PASS: 4. expired, replayed, exhausted and malformed codes are rejected");
  }

  // 5. The hash never embeds the code
  {
    const code = "11223344";
    const hash = hashRestoreCode(code, generateCodeSalt(), binding);
    assert.ok(!hash.includes(code));
    console.log("  ✅ PASS: 5. stored hash does not embed the plaintext code");
  }

  // 6. Client DTO never exposes codeHash, codeSalt or sessionBinding
  {
    const row = {
      id: "req_1",
      backupId: "rec_1",
      requestedBy: "user_super_1",
      status: "PENDING_CODE",
      operation: "RESTORE_APPLICATION_DATA",
      sessionBinding: "b".repeat(64),
      codeHash: "a".repeat(64),
      codeSalt: "c".repeat(32),
      codeExpiresAt: at,
      codeAttempts: 1,
      codeConsumedAt: null,
      codeSendCount: 1,
      lastCodeSentAt: at,
      expiresAt: at,
      authorizedUntil: null,
      claimedAt: null,
      executionLeaseUntil: null,
      heartbeatAt: null,
      restoreCommittedAt: null,
      failureStage: null,
      emergencyBackupId: null,
      healthChecks: null,
      failureReason: null,
      startedAt: null,
      completedAt: null,
      createdAt: at,
      updatedAt: at,
    } as unknown as RestoreRequest;
    const dto = toRestoreRequestDTO(row);
    const serialized = JSON.stringify(dto);
    for (const secretValue of [row.codeHash!, row.codeSalt!, row.sessionBinding!]) {
      assert.ok(!serialized.includes(secretValue), "secret material must not be serialized to the client");
    }
    for (const key of ["codeHash", "codeSalt", "sessionBinding"]) assert.ok(!(key in dto), `${key} must not be a DTO field`);
    console.log("  ✅ PASS: 6. restore request DTO never contains code hash, salt or session binding");
  }

  console.log("  Restore authorization code: all tests passed.\n");
}

if (require.main === module) {
  runRestoreCodeTests();
}
