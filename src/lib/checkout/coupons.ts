import type { AppliedCoupon } from "./types";

/**
 * Result of a coupon lookup. Applying a coupon always goes through
 * `validateCouponAction` (a Server Action backed by the real `Coupon`
 * table, see `couponServer.ts`) — this file only holds the shared result
 * shape, since it's referenced from client components.
 */
export type CouponResult = { ok: true; coupon: AppliedCoupon } | { ok: false; error: string };
