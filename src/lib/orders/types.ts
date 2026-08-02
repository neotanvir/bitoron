import type { CartItem } from "@/lib/cart";
import type {
  AdminOrder,
  AdminOrderItem,
  AdminOrderStatus,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderSource,
} from "@/lib/admin/store/types";

/**
 * Shared order domain — the SINGLE source of truth for orders across checkout
 * (storefront) and the Admin dashboard. Both surfaces read from and write to
 * the same `OrderRepository` (see `repository.ts`), so a customer placing an
 * order is immediately visible to the admin, and admin status changes persist
 * back to the same store.
 *
 * `OrderRecord` reuses the admin order shape (`AdminOrder`) so no data-mapping
 * layer is needed between the two surfaces. The checkout flow converts its
 * `PlacedOrder` into this shape once, at creation time, via `fromPlacedOrder`.
 */

export type {
  AdminOrder as OrderRecord,
  AdminOrderItem,
  AdminOrderStatus,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderSource,
};

export type { OrderInput } from "@/lib/admin/store/types";

/** Input for creating an order directly from checkout's `PlacedOrder`. */
export interface CreateOrderFromCheckoutInput {
  /** The checkout-built order (contact, address, items, totals, etc.). */
  placed: {
    orderNumber: string;
    placedAt: string;
    items: CartItem[];
    contact: { fullName: string; email: string; phone: string };
    address: {
      line1: string;
      line2: string;
      city: string;
      district: string;
      postcode: string;
    };
    deliveryMethod: { id: string; label: string; fee: number };
    paymentMethod: { id: string; label: string };
    coupon: { code: string; discount: number } | null;
    totals: {
      subtotal: number;
      deliveryFee: number;
      discount: number;
      total: number;
      totalProfit: number;
    };
  };
  /** The signed-in customer's id, or null for a guest order. */
  customerId: string | null;
  /** Optional reseller attribution snapshot. Null/omitted for direct orders. */
  reseller?: {
    id: string;
    fullName?: string;
    resellerCode?: string | null;
    referralNumber?: string | null;
    referralCode?: string | null;
  } | null;
}
