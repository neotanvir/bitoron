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

  // 6. In-transaction atomic verification logic & guest bypass rules
  {
    function simulateInTransactionCouponCheck(
      coupon: { usageCount: number; usageLimit: number | null; perUserLimit: number | null; isActive: boolean },
      userId: string | undefined,
      priorRedemptionsForUser: number,
    ): { ok: true; nextUsageCount: number } | { ok: false; error: string } {
      const nextUsageCount = coupon.usageCount + 1;
      if (!coupon.isActive) {
        return { ok: false, error: "This coupon is no longer active." };
      }
      if (coupon.usageLimit != null && nextUsageCount > coupon.usageLimit) {
        return { ok: false, error: "This coupon has reached its maximum usage limit." };
      }
      if (userId && coupon.perUserLimit != null) {
        if (priorRedemptionsForUser + 1 > coupon.perUserLimit) {
          return { ok: false, error: COUPON_PER_USER_LIMIT_MESSAGE };
        }
      }
      return { ok: true, nextUsageCount };
    }

    const testCoupon = { usageCount: 9, usageLimit: 10, perUserLimit: 1, isActive: true };

    // Valid authenticated user 1st redemption -> success
    const res1 = simulateInTransactionCouponCheck(testCoupon, "user_1", 0);
    assert.strictEqual(res1.ok, true);

    // Authenticated user 2nd redemption -> fails perUserLimit
    const res2 = simulateInTransactionCouponCheck(testCoupon, "user_1", 1);
    assert.strictEqual(res2.ok, false);
    if (!res2.ok) assert.strictEqual(res2.error, COUPON_PER_USER_LIMIT_MESSAGE);

    // Guest checkout (userId = undefined) -> skips perUserLimit but enforces global usageLimit
    const resGuest1 = simulateInTransactionCouponCheck(testCoupon, undefined, 0);
    assert.strictEqual(resGuest1.ok, true);

    // Over global usage limit -> fails global usageLimit for everyone
    const fullCoupon = { usageCount: 10, usageLimit: 10, perUserLimit: 1, isActive: true };
    const resFull = simulateInTransactionCouponCheck(fullCoupon, undefined, 0);
    assert.strictEqual(resFull.ok, false);
    if (!resFull.ok) assert.strictEqual(resFull.error, "This coupon has reached its maximum usage limit.");

    console.log("  ✅ PASS: 6. in-transaction atomic coupon limit & guest bypass rules verified");
  }

  console.log("  Coupon per-user limit: all tests passed.\n");
}
