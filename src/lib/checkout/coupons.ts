import type { AppliedCoupon, CouponType } from "./types";

interface CouponDefinition {
  type: CouponType;
  value: number;
}

/** Mock coupon table — a real implementation would validate server-side. */
const MOCK_COUPONS: Record<string, CouponDefinition> = {
  BITORON10: { type: "percentage", value: 10 },
  RESELL15: { type: "percentage", value: 15 },
  SAVE100: { type: "fixed", value: 100 },
};

export type CouponResult =
  | { ok: true; coupon: AppliedCoupon }
  | { ok: false; error: string };

/** Resolves the discount for a coupon type/value against a subtotal (capped at the subtotal). */
export function resolveDiscount(
  type: CouponType,
  value: number,
  subtotal: number,
): number {
  const raw = type === "percentage" ? (subtotal * value) / 100 : value;
  return Math.min(Math.round(raw), subtotal);
}

/**
 * Validates a coupon code against the mock table and computes its discount for
 * the given subtotal. Case-insensitive; trims whitespace.
 */
export function applyCoupon(code: string, subtotal: number): CouponResult {
  const normalized = code.trim().toUpperCase();

  if (!normalized) {
    return { ok: false, error: "Enter a coupon code." };
  }

  const definition = MOCK_COUPONS[normalized];
  if (!definition) {
    return { ok: false, error: "This coupon code is not valid." };
  }

  return {
    ok: true,
    coupon: {
      code: normalized,
      type: definition.type,
      value: definition.value,
      discount: resolveDiscount(definition.type, definition.value, subtotal),
    },
  };
}
