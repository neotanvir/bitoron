import assert from "node:assert";
import {
  computeWalletCreditDelta,
  manualCreditReference,
  resellerAdjustmentReference,
} from "./manualCredit";

/**
 * Phase A regression coverage for the reseller balance retry flow:
 * the delta math the admin modal uses must never re-credit an amount this
 * modal session has already applied, and the idempotency references must be
 * stable across retries of the same intent but distinct for a changed amount.
 */
export function runManualCreditUnitTests() {
  console.log("=== MANUAL WALLET CREDIT (PHASE A) UNIT TESTS ===");

  // 1. First save: full target is credited
  {
    assert.strictEqual(computeWalletCreditDelta(5000, 0, 0), 5000);
    assert.strictEqual(computeWalletCreditDelta(5000, 1200, 0), 3800);
    console.log("  ✅ PASS: 1. first save credits target minus baseline");
  }

  // 2. Retry after a successful credit with an unchanged draft: nothing left to credit
  {
    assert.strictEqual(computeWalletCreditDelta(5000, 0, 5000), 0, "unchanged retry must not double-credit");
    assert.strictEqual(computeWalletCreditDelta(5000, 1200, 3800), 0);
    console.log("  ✅ PASS: 2. unchanged retry credits zero");
  }

  // 3. Admin raises the target after a credit: only the difference is credited
  {
    assert.strictEqual(computeWalletCreditDelta(6000, 0, 5000), 1000);
    console.log("  ✅ PASS: 3. raised target credits only the difference");
  }

  // 4. Decreases are never applied from this field
  {
    assert.strictEqual(computeWalletCreditDelta(3000, 5000, 0), 0, "decreases are unsupported");
    assert.strictEqual(computeWalletCreditDelta(4000, 0, 5000), 0);
    console.log("  ✅ PASS: 4. decreases return zero delta");
  }

  // 5. Reference stability: same intent + same delta → same key (server-side no-op replay);
  //    a changed delta → a different key (a genuinely new credit).
  {
    const ref1 = resellerAdjustmentReference("reseller_1", "credit_abc", 5000);
    const ref1Retry = resellerAdjustmentReference("reseller_1", "credit_abc", 5000);
    const ref2 = resellerAdjustmentReference("reseller_1", "credit_abc", 6000);
    assert.strictEqual(ref1, ref1Retry, "retry of the same intent must reuse the reference");
    assert.notStrictEqual(ref1, ref2, "a changed amount is a distinct credit intent");
    assert.strictEqual(ref1, "reseller-adjust:reseller_1:credit_abc:5000.00");

    const direct1 = manualCreditReference("wallet_1", "credit_xyz", 500);
    assert.strictEqual(direct1, "manual-credit:wallet_1:credit_xyz:500.00");
    assert.strictEqual(manualCreditReference("wallet_1", "credit_xyz", 500), direct1, "same amount retries reuse the key");
    assert.notStrictEqual(direct1, manualCreditReference("wallet_1", "credit_xyz", 800), "changed amount is a distinct intent");
    assert.notStrictEqual(direct1, manualCreditReference("wallet_1", "credit_other", 500));
    console.log("  ✅ PASS: 5. idempotency references stable per intent, distinct per amount");
  }

  console.log("  Manual wallet credit: all tests passed.\n");
}

if (require.main === module) {
  runManualCreditUnitTests();
}
