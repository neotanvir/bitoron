import type { CartItem } from "@/lib/cart";
import type { AdminOrder, AdminOrderItem } from "@/lib/admin/store/types";
import type { CreateOrderFromCheckoutInput } from "./types";

/**
 * Maps a cart line item to an admin order line item. Pure — no side effects.
 * Line discount is derived from the order-level coupon proportionally when a
 * coupon was applied, otherwise zero.
 */
function toOrderItem(
  item: CartItem,
  lineDiscountFraction: number,
): AdminOrderItem {
  const gross = item.product.price * item.quantity;
  return {
    id: `${item.product.id}-${item.quantity}`,
    productId: item.product.id,
    name: item.product.name,
    quantity: item.quantity,
    price: item.product.price,
    discount: Math.round(gross * lineDiscountFraction),
  };
}

/**
 * Converts a checkout `PlacedOrder` (plus customer id) into the shared
 * `AdminOrder` shape used by both the order store and the admin dashboard.
 *
 * This is the ONE place where the two domains meet, so changing either side
 * later (e.g. a real backend returning its own order shape) only requires
 * editing this mapper.
 */
export function fromPlacedOrder({
  placed,
  customerId,
  reseller,
}: CreateOrderFromCheckoutInput): AdminOrder {
  const gross = placed.items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0,
  );
  // Proportional discount fraction per line so the line discounts sum to the
  // order-level coupon discount. Zero when no coupon.
  const fraction = gross > 0 && placed.coupon ? placed.coupon.discount / gross : 0;

  const items: AdminOrderItem[] = placed.items.map((item) =>
    toOrderItem(item, fraction),
  );

  // Map the checkout payment-method id to the admin payment-method enum.
  const paymentMethodMap: Record<string, AdminOrder["paymentMethod"]> = {
    cod: "COD",
    sslcommerz: "BKASH",
    stripe: "CARD",
  };

  const fullAddress = [
    placed.address.line1,
    placed.address.line2,
    placed.address.city,
    placed.address.district,
    placed.address.postcode,
  ]
    .filter(Boolean)
    .join(", ");

  return {
    id: placed.orderNumber,
    orderNumber: placed.orderNumber,
    source: reseller ? "RESELLER" : "WEBSITE",
    customerId,
    customerName: placed.contact.fullName,
    phone: placed.contact.phone,
    email: placed.contact.email || undefined,
    address: fullAddress,
    // Billing defaults to the shipping address (same address for COD orders).
    billingAddress: fullAddress,
    items,
    shippingCharge: placed.totals.deliveryFee,
    courier: placed.deliveryMethod.label,
    paymentMethod: paymentMethodMap[placed.paymentMethod.id] ?? "COD",
    paymentStatus: "PENDING",
    status: "PENDING",
    notes: placed.coupon ? `Coupon: ${placed.coupon.code}` : "",
    resellerCode: reseller?.resellerCode ?? reseller?.referralNumber ?? reseller?.referralCode ?? null,
    referralNumber: reseller?.referralNumber ?? reseller?.resellerCode ?? null,
    referralCode: reseller?.referralCode ?? reseller?.resellerCode ?? null,
    createdAt: placed.placedAt,
    updatedAt: placed.placedAt,
  };
}
