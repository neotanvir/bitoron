import type { AppliedCoupon, OrderSummaryTotals } from "./types";

/**
 * Recomputes an applied coupon's discount against the current subtotal, so the
 * discount stays correct if cart contents change after a coupon is applied.
 * Returns 0 when there is no coupon.
 */
export function couponDiscountFor(coupon: AppliedCoupon | null, subtotal: number): number {
  if (!coupon) return 0;
  const raw = coupon.type === "percentage" ? (subtotal * coupon.value) / 100 : coupon.value;
  return Math.min(Math.round(raw), subtotal);
}

/**
 * Derives the order totals shown in the summary. `total` is never negative and
 * excludes shipping when the discount exceeds the goods subtotal.
 */
export function computeOrderTotals(
  subtotal: number,
  totalProfit: number,
  deliveryFee: number,
  discount: number,
): OrderSummaryTotals {
  const total = Math.max(0, subtotal - discount) + deliveryFee;
  return { subtotal, deliveryFee, discount, total, totalProfit };
}
