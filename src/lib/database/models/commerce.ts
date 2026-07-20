import type { ID, JsonObject, Money, Timestamps } from "../common";
import type {
  AddressType,
  CartStatus,
  CouponType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "../enums";

export interface Address extends Timestamps {
  id: ID;
  userId: ID;
  type: AddressType;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  district: string;
  postcode: string;
  /** ISO 3166-1 alpha-2, defaults to "BD". */
  country: string;
  isDefault: boolean;
}

/** A pre-checkout basket. Belongs to a user or an anonymous session. */
export interface Cart extends Timestamps {
  id: ID;
  /** Null for guest carts. */
  userId: ID | null;
  /** Anonymous cart identifier (cookie), null for user carts. */
  sessionId: string | null;
  status: CartStatus;
}

export interface CartItem extends Timestamps {
  id: ID;
  cartId: ID;
  productId: ID;
  variantId: ID | null;
  quantity: number;
}

/**
 * An immutable record created at checkout. Monetary totals are stored (not
 * derived) so a placed order never changes if catalog prices later change.
 */
export interface Order extends Timestamps {
  id: ID;
  /** Human-facing unique reference, e.g. "BIT-20260720-4821". */
  orderNumber: string;
  userId: ID;
  /** The reseller who sold this order, if any. */
  resellerId: ID | null;
  status: OrderStatus;
  /** ISO 4217, e.g. "BDT". */
  currency: string;
  subtotal: Money;
  discountTotal: Money;
  shippingTotal: Money;
  taxTotal: Money;
  grandTotal: Money;
  /** Sum of per-line reseller-profit snapshots. */
  totalProfit: Money;
  couponId: ID | null;
  shippingAddressId: ID;
  billingAddressId: ID | null;
  placedAt: Date;
}

/** A line on an order. Product details are snapshotted for immutability. */
export interface OrderItem extends Timestamps {
  id: ID;
  orderId: ID;
  productId: ID;
  variantId: ID | null;
  productName: string;
  sku: string | null;
  unitPrice: Money;
  unitCost: Money;
  quantity: number;
  lineTotal: Money;
  /** Reseller profit captured for this line: (unitPrice − unitCost) × quantity. */
  resellerProfit: Money;
}

/** A payment attempt against an order (an order may have several). */
export interface Payment extends Timestamps {
  id: ID;
  orderId: ID;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: Money;
  currency: string;
  /** Gateway reference, null for pending/COD. */
  transactionId: string | null;
  gatewayResponse: JsonObject | null;
  paidAt: Date | null;
}

export interface Coupon extends Timestamps {
  id: ID;
  /** Unique, case-insensitive code. */
  code: string;
  type: CouponType;
  /** Percentage (0–100) when type is PERCENTAGE, otherwise a fixed BDT amount. */
  value: Money;
  minSubtotal: Money | null;
  maxDiscount: Money | null;
  /** Global redemption cap, null for unlimited. */
  usageLimit: number | null;
  usageCount: number;
  /** Per-user redemption cap, null for unlimited. */
  perUserLimit: number | null;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
}
