/**
 * Pure coupon redemption rules (H6), shared by the apply-time validation and
 * the submit-time resolution in `couponServer.ts` so both paths enforce
 * identical policy. Kept free of Prisma imports so the rule is unit-testable
 * in isolation, matching the repo's regression-suite pattern.
 */

export const COUPON_PER_USER_LIMIT_MESSAGE =
  "You have already redeemed this coupon the maximum number of times.";

/**
 * Per-user coupon limit: rejects a redemption when the buyer has already used
 * the coupon `perUserLimit` times (counted from their prior orders).
 *
 * - `perUserLimit` null/undefined → unlimited, never blocks.
 * - Only called for authenticated buyers — guest checkouts pass no userId and
 *   skip the check entirely, since the anonymous fallback account is shared
 *   across all guests and counting its orders would poison the limit for
 *   everyone.
 *
 * Returns the user-facing error message, or undefined when the redemption is
 * allowed.
 */
export function couponPerUserLimitError(
  perUserLimit: number | null | undefined,
  priorRedemptions: number,
): string | undefined {
  if (perUserLimit == null) return undefined;
  const limit = Number(perUserLimit);
  if (!Number.isFinite(limit)) return undefined;
  if (priorRedemptions >= limit) {
    return COUPON_PER_USER_LIMIT_MESSAGE;
  }
  return undefined;
}
