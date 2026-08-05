import "server-only";
import { prisma } from "@/lib/prisma";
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
 */
export async function resolveCoupon(codeInput: string, subtotal: number): Promise<CouponResolution> {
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
