import { orderGrandTotal } from "@/lib/admin/store/types";
import type { AdminOrder } from "@/lib/admin/store/types";

/**
 * Pure read-model helpers for reseller-facing order/sales stats. Each takes the
 * orders to aggregate over (supplied by the caller from the shared order store
 * or repository), so these stay decoupled from storage and trivially testable.
 *
 * They reuse `orderGrandTotal` for the money math — no duplicated calculation.
 */

/** All orders attributed to a reseller (by `resellerId`). */
export function getOrdersByReseller(orders: AdminOrder[], resellerId: string): AdminOrder[] {
  return orders.filter((order) => order.resellerId === resellerId);
}

/** Total sales value (sum of order grand totals) for a reseller, in BDT. */
export function getResellerSales(orders: AdminOrder[], resellerId: string): number {
  return getOrdersByReseller(orders, resellerId).reduce(
    (sum, order) => sum + orderGrandTotal(order),
    0,
  );
}

/** Number of orders attributed to a reseller. */
export function getResellerOrderCount(orders: AdminOrder[], resellerId: string): number {
  return getOrdersByReseller(orders, resellerId).length;
}
