import assert from "node:assert";
import {
  generateRestoreCode,
  generateCodeSalt,
  hashRestoreCode,
  computeCodeExpiry,
  verifyRestoreCode,
  RESTORE_CODE_LENGTH,
  RESTORE_CODE_MAX_ATTEMPTS,
  type CodeVerifyState,
} from "./restoreCode";

/**
 * Regression tests for the restore authorization code — the security-critical
 * gate between "SUPER_ADMIN clicked restore" and "the database actually gets
 * replaced". Covers every failure mode the Backup & Recovery Center spec
 * explicitly calls out: invalid code, expired code, reused code, and too
 * many attempts.
 */
export function runRestoreCodeTests() {
  console.log("=== RESTORE AUTHORIZATION CODE TESTS ===");

  const freshState = (overrides: Partial<CodeVerifyState> = {}): CodeVerifyState => {
    const code = generateRestoreCode();
    const salt = generateCodeSalt();
    return {
      codeHash: hashRestoreCode(code, salt),
      codeSalt: salt,
      codeExpiresAt: computeCodeExpiry(),
      codeAttempts: 0,
      codeConsumedAt: null,
      ...overrides,
    };
  };

  // 1. Generated codes are the right length, numeric, and not trivially predictable
  {
    const codes = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const code = generateRestoreCode();
      assert.strictEqual(code.length, RESTORE_CODE_LENGTH, "code has the configured length");
      assert.ok(/^\d+$/.test(code), "code is numeric");
      codes.add(code);
    }
    assert.ok(codes.size > 190, "codes are not colliding constantly (weak RNG signal)");
    console.log("  ✅ PASS: 1. generated codes are well-formed and not obviously predictable");
  }

  // 2. Correct code, fresh state → verifies
  {
    const code = generateRestoreCode();
    const salt = generateCodeSalt();
    const state = freshState({ codeHash: hashRestoreCode(code, salt), codeSalt: salt });
    const result = verifyRestoreCode(code, state);
    assert.strictEqual(result.ok, true);
    console.log("  ✅ PASS: 2. correct code against fresh state verifies");
  }

  // 3. Never persisted state (no code ever requested) → NOT_REQUESTED
  {
    const result = verifyRestoreCode("12345678", {
      codeHash: null,
      codeSalt: null,
      codeExpiresAt: null,
      codeAttempts: 0,
      codeConsumedAt: null,
    });
    assert.strictEqual(result.ok, false);
    assert.strictEqual((result as { reason: string }).reason, "NOT_REQUESTED");
    console.log("  ✅ PASS: 3. no code ever requested is rejected distinctly");
  }

  // 4. Invalid/wrong code → INVALID_CODE, does not throw
  {
    const state = freshState();
    const result = verifyRestoreCode("00000000", state);
    assert.strictEqual(result.ok, false);
    assert.strictEqual((result as { reason: string }).reason, "INVALID_CODE");
    console.log("  ✅ PASS: 4. wrong code is rejected as INVALID_CODE");
  }

  // 5. Expired code → EXPIRED, even if the digits are correct
  {
    const code = generateRestoreCode();
    const salt = generateCodeSalt();
    const state = freshState({
      codeHash: hashRestoreCode(code, salt),
      codeSalt: salt,
      codeExpiresAt: new Date(Date.now() - 1000), // already in the past
    });
    const result = verifyRestoreCode(code, state);
    assert.strictEqual(result.ok, false);
    assert.strictEqual((result as { reason: string }).reason, "EXPIRED");
    console.log("  ✅ PASS: 5. expired code is rejected even with correct digits");
  }

  // 6. Already-consumed code → ALREADY_CONSUMED (single-use enforced)
  {
    const code = generateRestoreCode();
    const salt = generateCodeSalt();
    const state = freshState({
      codeHash: hashRestoreCode(code, salt),
      codeSalt: salt,
      codeConsumedAt: new Date(),
    });
    const result = verifyRestoreCode(code, state);
    assert.strictEqual(result.ok, false);
    assert.strictEqual((result as { reason: string }).reason, "ALREADY_CONSUMED");
    console.log("  ✅ PASS: 6. reused code is rejected — single-use enforced");
  }

  // 7. Too many attempts already recorded → TOO_MANY_ATTEMPTS, even with the correct code
  {
    const code = generateRestoreCode();
    const salt = generateCodeSalt();
    const state = freshState({
      codeHash: hashRestoreCode(code, salt),
      codeSalt: salt,
      codeAttempts: RESTORE_CODE_MAX_ATTEMPTS,
    });
    const result = verifyRestoreCode(code, state);
    assert.strictEqual(result.ok, false);
    assert.strictEqual((result as { reason: string }).reason, "TOO_MANY_ATTEMPTS");
    console.log("  ✅ PASS: 7. exhausted attempts rejects even the correct code");
  }

  // 8. Malformed submission (wrong shape, not just wrong digits) → INVALID_CODE, never throws
  {
    const state = freshState();
    for (const bad of ["1234567", "123456789", "abcdefgh", "", "12 34 56 78"]) {
      const result = verifyRestoreCode(bad, state);
      assert.strictEqual(result.ok, false, `"${bad}" must not verify`);
    }
    console.log("  ✅ PASS: 8. malformed submissions are rejected without throwing");
  }

  // 9. Hash never contains the plaintext code as a substring (sanity check on the hashing scheme itself)
  {
    const code = "12345678";
    const salt = generateCodeSalt();
    const hash = hashRestoreCode(code, salt);
    assert.ok(!hash.includes(code), "hash must not leak the plaintext code");
    assert.strictEqual(hash.length, 64, "sha256 hex digest is 64 chars");
    console.log("  ✅ PASS: 9. hash does not embed the plaintext code");
  }

  console.log("✅ ALL RESTORE AUTHORIZATION CODE TESTS PASSED!\n");
}

if (require.main === module) {
  runRestoreCodeTests();
}
