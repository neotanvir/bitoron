import "server-only";
import { prisma } from "@/lib/prisma";
import { couponPerUserLimitError } from "./couponRules";
import type { CouponType } from "./types";

export interface ResolvedCoupon {
  couponId: string;
  code: string;
  type: CouponType;
  value: number;
  discount: number;
}

export type CouponResolution = { ok: true; coupon: ResolvedCoupon } | { ok: false; error: string };

/**
 * Validates a coupon code against the real `Coupon` table for a given
 * subtotal. This is the single source of truth for coupon validity — used
 * both when the customer applies a code at checkout and again when the order
 * is actually created, so a code that "applies" is guaranteed to still be
 * honored at submit time.
 *
 * `userId` (H6) enables the per-user redemption limit (`Coupon.perUserLimit`),
 * counted from the buyer's prior orders. Callers pass it only for
 * session-authenticated buyers — guest checkouts omit it, keeping guest
 * behavior unchanged (the anonymous fallback account is shared, so its order
 * history must not count against any individual guest).
 */
export async function resolveCoupon(
  codeInput: string,
  subtotal: number,
  userId?: string | null,
): Promise<CouponResolution> {
  const code = codeInput.trim().toUpperCase();
  if (!code) {
    return { ok: false, error: "Enter a coupon code." };
  }

  const coupon = await prisma.coupon.findUnique({ where: { code } });
  const now = new Date();
  const isValid =
    !!coupon &&
    coupon.isActive &&
    (!coupon.startsAt || coupon.startsAt <= now) &&
    (!coupon.expiresAt || coupon.expiresAt >= now) &&
    (!coupon.minSubtotal || subtotal >= Number(coupon.minSubtotal)) &&
    (coupon.usageLimit == null || coupon.usageCount < coupon.usageLimit);

  if (!isValid) {
    return {
      ok: false,
      error: coupon ? "This coupon is no longer valid." : "This coupon code is not valid.",
    };
  }

  if (userId && coupon.perUserLimit != null) {
    const priorRedemptions = await prisma.order.count({
      where: { couponId: coupon.id, userId },
    });
    const perUserError = couponPerUserLimitError(coupon.perUserLimit, priorRedemptions);
    if (perUserError) {
      return { ok: false, error: perUserError };
    }
  }

  const rawDiscount =
    coupon.type === "PERCENTAGE" ? (subtotal * Number(coupon.value)) / 100 : Number(coupon.value);
  const cap = coupon.maxDiscount ? Math.min(Number(coupon.maxDiscount), subtotal) : subtotal;
  const discount = Math.min(Math.round(rawDiscount), cap);

  return {
    ok: true,
    coupon: {
      couponId: coupon.id,
      code: coupon.code,
      type: coupon.type === "PERCENTAGE" ? "percentage" : "fixed",
      value: Number(coupon.value),
      discount,
    },
  };
}
