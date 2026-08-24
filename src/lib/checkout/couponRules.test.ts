import assert from "node:assert";
import { COUPON_PER_USER_LIMIT_MESSAGE, couponPerUserLimitError } from "./couponRules";

/**
 * Regression tests for the per-user coupon redemption limit (H6). The rule is
 * enforced inside `resolveCoupon` for authenticated buyers only — guests skip
 * it entirely — so these tests pin the pure decision the server applies.
 */

export function runCouponPerUserLimitTests() {
  console.log("=== COUPON PER-USER LIMIT REGRESSION TESTS ===");

  // 1. No per-user limit configured → never blocks
  {
    assert.strictEqual(couponPerUserLimitError(null, 99), undefined, "null limit never blocks");
    assert.strictEqual(couponPerUserLimitError(undefined, 99), undefined, "undefined limit never blocks");
    console.log("  ✅ PASS: 1. unlimited coupons never block");
  }

  // 2. First redemption always allowed
  {
    assert.strictEqual(couponPerUserLimitError(1, 0), undefined, "limit 1, 0 prior redemptions → allowed");
    assert.strictEqual(couponPerUserLimitError(3, 0), undefined, "limit 3, 0 prior redemptions → allowed");
    console.log("  ✅ PASS: 2. first redemption is always allowed");
  }

  // 3. Quota exhausted → rejected with the user-facing message
  {
    assert.strictEqual(
      couponPerUserLimitError(1, 1),
      COUPON_PER_USER_LIMIT_MESSAGE,
      "limit 1, 1 prior → rejected",
    );
    assert.strictEqual(
      couponPerUserLimitError(3, 3),
      COUPON_PER_USER_LIMIT_MESSAGE,
      "limit 3, 3 prior → rejected",
    );
    assert.strictEqual(
      couponPerUserLimitError(2, 7),
      COUPON_PER_USER_LIMIT_MESSAGE,
      "already over quota → rejected",
    );
    console.log("  ✅ PASS: 3. exhausted quota is rejected with the standard message");
  }

  // 4. Under quota → allowed
  {
    assert.strictEqual(couponPerUserLimitError(3, 2), undefined, "limit 3, 2 prior → allowed");
    assert.strictEqual(couponPerUserLimitError(5, 4), undefined, "limit 5, 4 prior → allowed");
    console.log("  ✅ PASS: 4. under-quota redemptions are allowed");
  }

  // 5. Defensive: non-finite limits are ignored, literal 0 blocks everything
  {
    assert.strictEqual(couponPerUserLimitError(Number.NaN, 0), undefined, "NaN limit ignored");
    assert.strictEqual(
      couponPerUserLimitError(0, 0),
      COUPON_PER_USER_LIMIT_MESSAGE,
      "literal 0 limit rejects (nothing redeemable)",
    );
    console.log("  ✅ PASS: 5. defensive handling of non-finite and zero limits");
  }

  console.log("  Coupon per-user limit: all tests passed.\n");
}
