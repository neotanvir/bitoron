import type { AdminOrderStatus } from "@/lib/admin/store/types";

/**
 * The forward order lifecycle, in order. Terminal/cancellation statuses branch
 * off and are handled specially by `orderTimeline` below.
 */
const FORWARD_LIFECYCLE: AdminOrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
];

/** Terminal statuses that end the lifecycle without reaching "Delivered". */
const TERMINAL: AdminOrderStatus[] = ["CANCELLED", "RETURNED", "REFUNDED"];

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

const LABELS: Record<AdminOrderStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  HOLD_APPLIED: "Hold Applied",
  PROCESSING: "Processing",
  PACKED: "Packed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
  REFUNDED: "Refunded",
  CLOSED: "Closed",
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
