import assert from "node:assert";
import { createHash } from "node:crypto";
import type { RestoreRequest } from "@prisma/client";
import {
  RESTORE_CODE_LENGTH,
  RESTORE_CODE_MAX_ATTEMPTS,
  RESTORE_CODE_TTL_MINUTES,
  computeCodeExpiry,
  computeSessionBinding,
  deriveRestoreCodeKey,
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
  const key = deriveRestoreCodeKey(secret);
  const binding: CodeBinding = {
    requestId: "req_1",
    backupId: "rec_1",
    requestedBy: "user_super_1",
    sessionBinding: computeSessionBinding("session_1", secret),
    operation: "RESTORE_APPLICATION_DATA",
  };
  const fresh = (code: string, salt: string, overrides: Partial<CodeVerifyState> = {}): CodeVerifyState => ({
    codeHash: hashRestoreCode(code, salt, binding, key),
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
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt), binding, key, at), { ok: true });
    console.log("  ✅ PASS: 2. correct code verifies in its own context");
  }

  // 3. Binding: requester, session, request, backup and operation are all part of the hash
  {
    const code = "12345678";
    const salt = generateCodeSalt();
    const hash = hashRestoreCode(code, salt, binding, key);
    const variants: Array<[string, CodeBinding]> = [
      ["another SUPER_ADMIN", { ...binding, requestedBy: "user_super_2" }],
      ["another session", { ...binding, sessionBinding: computeSessionBinding("session_2", secret) }],
      ["another request", { ...binding, requestId: "req_2" }],
      ["another backup (tampered backupId)", { ...binding, backupId: "rec_2" }],
      ["another operation", { ...binding, operation: "SOMETHING_ELSE" }],
    ];
    for (const [label, other] of variants) {
      assert.strictEqual(restoreCodeMatches(code, salt, hash, other, key), false, `code must not verify for ${label}`);
    }
    assert.strictEqual(restoreCodeMatches(code, salt, hash, binding, key), true);
    assert.notStrictEqual(computeSessionBinding("session_1", secret), "session_1", "raw session id is never the stored binding");
    assert.throws(() => computeSessionBinding("s", "short"));
    console.log("  ✅ PASS: 3. code is bound to requester, session, request, backup and operation");
  }

  // 4. Expiry, single use (replay), attempt limit, malformed input
  {
    const code = "87654321";
    const salt = generateCodeSalt();
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt), binding, key, new Date("2026-09-15T10:11:00Z")), { ok: false, reason: "EXPIRED" });
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeConsumedAt: at }), binding, key, at), { ok: false, reason: "ALREADY_CONSUMED" });
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeAttempts: RESTORE_CODE_MAX_ATTEMPTS }), binding, key, at), { ok: false, reason: "TOO_MANY_ATTEMPTS" });
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeHash: null }), binding, key, at), { ok: false, reason: "NOT_REQUESTED" });
    for (const bad of ["", "1234567", "123456789", "abcdefgh", "1234 5678"]) {
      assert.deepStrictEqual(verifyRestoreCode(bad, fresh(code, salt), binding, key, at), { ok: false, reason: "INVALID_CODE" });
    }
    console.log("  ✅ PASS: 4. expired, replayed, exhausted and malformed codes are rejected");
  }

  // 5. The hash never embeds the code
  {
    const code = "11223344";
    const hash = hashRestoreCode(code, generateCodeSalt(), binding, key);
    assert.ok(!hash.includes(code));
    console.log("  ✅ PASS: 5. stored hash does not embed the plaintext code");
  }

  // 7. v3 keyed hash: only the server-derived key verifies; unkeyed (v2-style) or other-secret hashes never do
  {
    const code = "24681357";
    const salt = generateCodeSalt();
    const hash = hashRestoreCode(code, salt, binding, key);
    const otherKey = deriveRestoreCodeKey("a-different-server-secret-value");
    assert.strictEqual(restoreCodeMatches(code, salt, hash, binding, otherKey), false, "a hash made with another secret never verifies");
    assert.notStrictEqual(hashRestoreCode(code, salt, binding, otherKey), hash, "the key changes the hash");
    const unkeyedV2 = createHash("sha256")
      .update(["v2", salt, code, binding.requestId, binding.backupId, binding.requestedBy, binding.sessionBinding, binding.operation].join(":"))
      .digest("hex");
    assert.notStrictEqual(unkeyedV2, hash, "v3 differs from the old unkeyed scheme");
    assert.strictEqual(restoreCodeMatches(code, salt, unkeyedV2, binding, key), false, "an old unkeyed hash is never accepted");
    assert.throws(() => deriveRestoreCodeKey("short"), "a short server secret is refused");
    assert.ok(deriveRestoreCodeKey(secret).equals(key), "key derivation is deterministic for one secret");
    console.log("  ✅ PASS: 7. v3 HMAC-SHA256: only the server-derived key verifies (no offline brute force from a leaked row)");
  }

  // 8. Approved limits: 8 digits, 10-minute expiry, 5 attempts
  {
    assert.strictEqual(RESTORE_CODE_LENGTH, 8, "code length stays 8");
    assert.strictEqual(RESTORE_CODE_TTL_MINUTES, 10, "expiry stays 10 minutes");
    assert.strictEqual(RESTORE_CODE_MAX_ATTEMPTS, 5, "attempts raised to 5");
    const code = "13572468";
    const salt = generateCodeSalt();
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeAttempts: 4 }), binding, key, at), { ok: true }, "the 5th attempt is still allowed");
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt, { codeAttempts: 5 }), binding, key, at), { ok: false, reason: "TOO_MANY_ATTEMPTS" }, "a 6th is not");
    assert.deepStrictEqual(verifyRestoreCode(code, fresh(code, salt), binding, key, new Date("2026-09-15T10:09:59Z")), { ok: true }, "valid just before 10 minutes");
    console.log("  ✅ PASS: 8. limits: 8 digits, 10-minute expiry, 5 attempts");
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
