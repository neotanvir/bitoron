import type { PaymentMethod, PaymentMethodId } from "./types";

/**
 * Payment gateways. Only Cash on Delivery is enabled today; SSLCommerz and
 * Stripe are declared but disabled so the selector and the rest of the flow
 * already account for them — each can be turned on by flipping `enabled` and
 * adding its integration behind the checkout submit, without reshaping the UI.
 */
export const paymentMethods: PaymentMethod[] = [
  {
    id: "cod",
    label: "Cash on Delivery",
    description: "Pay in cash when your order arrives",
    enabled: true,
  },
  {
    id: "sslcommerz",
    label: "bKash / Nagad / Card (SSLCommerz)",
    description: "Online payment — coming soon",
    enabled: false,
  },
  {
    id: "stripe",
    label: "International Card (Stripe)",
    description: "Pay with an international card — coming soon",
    enabled: false,
  },
];

export const DEFAULT_PAYMENT_METHOD_ID: PaymentMethodId = "cod";

export function getPaymentMethod(id: PaymentMethodId): PaymentMethod {
  return paymentMethods.find((method) => method.id === id) ?? paymentMethods[0];
}
