import type { CartItem } from "@/lib/cart";

export interface ContactInfo {
  fullName: string;
  email: string;
  phone: string;
}

export interface ShippingAddress {
  line1: string;
  line2: string;
  city: string;
  district: string;
  postcode: string;
}

export type DeliveryMethodId = "standard" | "express";
export type PaymentMethodId = "cod" | "sslcommerz" | "stripe";

export interface DeliveryMethod {
  id: DeliveryMethodId;
  label: string;
  description: string;
  fee: number;
  etaDays: string;
}

export interface PaymentMethod {
  id: PaymentMethodId;
  label: string;
  description: string;
  /** Whether this gateway is usable now. Disabled gateways are placeholders for future integration. */
  enabled: boolean;
}

export type CouponType = "percentage" | "fixed";

export interface AppliedCoupon {
  code: string;
  type: CouponType;
  /** Percentage (0-100) or a fixed BDT amount, depending on `type`. */
  value: number;
  /** The resolved discount amount in BDT for the current subtotal. */
  discount: number;
}

/** All the user-entered checkout state, independent of the cart contents. */
export interface CheckoutFormState {
  contact: ContactInfo;
  address: ShippingAddress;
  deliveryMethodId: DeliveryMethodId;
  paymentMethodId: PaymentMethodId;
  coupon: AppliedCoupon | null;
}

export interface OrderSummaryTotals {
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  totalProfit: number;
}

/** Map of field name → error message. Empty means valid. */
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

/**
 * A completed (mock) order. This is the shape a real backend would return
 * from an order-create call; here it is built client-side and stashed for the
 * success page.
 */
export interface PlacedOrder {
  orderNumber: string;
  placedAt: string;
  items: CartItem[];
  contact: ContactInfo;
  address: ShippingAddress;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  coupon: AppliedCoupon | null;
  totals: OrderSummaryTotals;
  /** Set when a new customer account was created during checkout. */
  accountCreated?: boolean;
  /** Set when checkout phone/email matched an existing user account. */
  isExistingUser?: boolean;
  /**
   * Set when the customer checked "Create a Bitoron account for me" but the
   * phone/email already belongs to an existing account (any role) — no new
   * account was created; the customer should be told to log in instead.
   */
  accountExists?: boolean;
  /** Single-use token for setting password on newly created accounts. */
  setupToken?: string;
}
