import type { CartItem } from "@/lib/cart";
import { getDeliveryMethod } from "./deliveryMethods";
import { getPaymentMethod } from "./paymentMethods";
import { computeOrderTotals, couponDiscountFor } from "./pricing";
import type { CheckoutFormState, PlacedOrder } from "./types";

/** Generates a human-readable mock order number, e.g. BIT-20260720-4821. */
export function generateOrderNumber(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const random = Math.floor(1000 + Math.random() * 9000);
  return `BIT-${year}${month}${day}-${random}`;
}

export interface CreateOrderInput {
  form: CheckoutFormState;
  items: CartItem[];
  subtotal: number;
  totalProfit: number;
}

/**
 * Assembles a `PlacedOrder` from the checkout form state and cart snapshot.
 * Pure aside from the generated order number/timestamp — no network calls. A
 * real backend would replace this with an order-create request; the return
 * shape is intentionally the same so the success UI need not change.
 */
export function createOrder({
  form,
  items,
  subtotal,
  totalProfit,
}: CreateOrderInput): PlacedOrder {
  const deliveryMethod = getDeliveryMethod(form.deliveryMethodId);
  const paymentMethod = getPaymentMethod(form.paymentMethodId);
  const discount = couponDiscountFor(form.coupon, subtotal);
  const totals = computeOrderTotals(subtotal, totalProfit, deliveryMethod.fee, discount);

  return {
    orderNumber: generateOrderNumber(),
    placedAt: new Date().toISOString(),
    items,
    contact: form.contact,
    address: form.address,
    deliveryMethod,
    paymentMethod,
    coupon: form.coupon,
    totals,
  };
}
