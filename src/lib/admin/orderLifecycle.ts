import type { AdminOrderStatus } from "@/lib/admin/store/types";
import type { OrderStatus } from "@prisma/client";

/**
 * The forward order lifecycle, in order. Only real Prisma `OrderStatus`
 * values — `AdminOrderStatus` (the legacy mock type) also includes
 * "CONFIRMED"/"PACKED", which no real order can ever have, so they're
 * deliberately excluded here (they'd render as permanently-unreached dead
 * steps in the timeline otherwise). Terminal/cancellation statuses branch
 * off and are handled specially by `orderTimeline` below.
 */
const FORWARD_LIFECYCLE: AdminOrderStatus[] = [
  "PENDING",
  "HOLD_APPLIED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
];

/** Terminal statuses that end the lifecycle without reaching "Delivered". */
const TERMINAL: AdminOrderStatus[] = ["CANCELLED", "RETURNED", "REFUNDED"];

/**
 * Business-facing labels for real order statuses — used everywhere a status
 * is shown to an admin or reseller (table badges, filters, the edit modal's
 * dropdown, this timeline), so the same status always reads the same way.
 * Relabels HOLD_APPLIED/SHIPPED/RETURNED to match the requested admin
 * vocabulary (Approved/In Transit/Delivery Failed) without changing the
 * underlying `Order.status` enum — no schema/migration, no risk to the
 * ledger-hold-transition logic in `orderService.updateOrderStatus`, which
 * still switches on the real "SHIPPED"/"CANCELLED" values.
 */
export const ORDER_STATUS_LABELS: Record<
  "PENDING" | "HOLD_APPLIED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED" | "REFUNDED" | "CLOSED",
  string
> = {
  PENDING: "Pending",
  HOLD_APPLIED: "Approved",
  PROCESSING: "Processing",
  SHIPPED: "In Transit",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Delivery Failed",
  REFUNDED: "Refunded",
  CLOSED: "Closed",
};

/**
 * The single source of truth for which order status transitions are
 * allowed, shared by the server-side enforcement in
 * `OrderService.updateOrderStatus` and the admin status-picker UI (which
 * filters its options against this so an admin can never even select an
 * invalid target). Keeping this in `orderLifecycle.ts` (no Prisma/server
 * imports) rather than `orderService.ts` lets client components import it
 * safely.
 */
export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["HOLD_APPLIED", "PROCESSING", "CANCELLED"],
  HOLD_APPLIED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED", "CANCELLED"],
  // RETURNED/REFUNDED here represent a post-delivery return (customer sent
  // the item back, or was refunded after receiving it) — distinct from the
  // pre-delivery "Delivery Failed" RETURNED reachable from SHIPPED above.
  // OrderService.updateOrderStatus reverses any accrued reseller profit
  // when entering either of these from DELIVERED.
  DELIVERED: ["CLOSED", "RETURNED", "REFUNDED"],
  CANCELLED: [],
  RETURNED: ["CLOSED", "REFUNDED"],
  REFUNDED: ["CLOSED"],
  CLOSED: [],
};

/** Looks up the business label for a real order status; falls back to a generic humanization for anything unexpected. */
export function humanizeOrderStatus(status: string): string {
  if (status in ORDER_STATUS_LABELS) {
    return ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS];
  }
  const lower = status.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export interface OrderTimelineStep {
  status: AdminOrderStatus;
  label: string;
  /** Whether this step has been reached (current or earlier in the flow). */
  reached: boolean;
  /** Whether this is the current status. */
  current: boolean;
}

export interface OrderTimeline {
  steps: OrderTimelineStep[];
  /** True when the order was cancelled/returned/refunded instead of fulfilled. */
  terminated: boolean;
}

// Matches ORDER_STATUS_LABELS above for the statuses that can actually
// occur; CONFIRMED/PACKED are unreachable but kept here so this Record stays
// exhaustive over the (wider, legacy) AdminOrderStatus type.
const LABELS: Record<AdminOrderStatus, string> = {
  ...ORDER_STATUS_LABELS,
  CONFIRMED: "Confirmed",
  PACKED: "Packed",
};

/**
 * Builds the visual order-lifecycle timeline for a given status. Pure — no
 * side effects — so it is easy to test and reuse.
 *
 * For forward statuses, steps up to and including the current one are marked
 * `reached`. For terminal statuses (cancelled/returned/refunded), every
 * forward step after the point of failure is marked unreached and the
 * terminal step is appended as current.
 */
export function orderTimeline(current: AdminOrderStatus): OrderTimeline {
  if (TERMINAL.includes(current)) {
    // On cancellation, show the forward flow up to where it stopped being
    // "alive" (best-effort: all forward steps unreached), then the terminal.
    return {
      terminated: true,
      steps: [
        ...FORWARD_LIFECYCLE.map((status) => ({
          status,
          label: LABELS[status],
          reached: false,
          current: false,
        })),
        { status: current, label: LABELS[current], reached: true, current: true },
      ],
    };
  }

  const currentIndex = FORWARD_LIFECYCLE.indexOf(current);
  return {
    terminated: false,
    steps: FORWARD_LIFECYCLE.map((status, index) => ({
      status,
      label: LABELS[status],
      reached: currentIndex >= 0 && index <= currentIndex,
      current: status === current,
    })),
  };
}
