import { mockLowStock } from "./mockData";
import type { LowStockItem, RevenueSummary } from "./types";

/**
 * Dashboard aggregates. These are read-model projections (not part of the
 * repository interfaces), so they are computed directly from the mock data; a
 * real implementation would back them with SQL aggregates.
 *
 * The range-scoped headline metrics (revenue, orders, customers) are computed
 * client-side from the admin store in `DashboardMetrics`; these are the static
 * widget snapshots.
 */

export function getRevenueSummary(): RevenueSummary {
  const points = [
    { label: "Feb", amount: 42000 },
    { label: "Mar", amount: 51000 },
    { label: "Apr", amount: 47000 },
    { label: "May", amount: 63000 },
    { label: "Jun", amount: 72000 },
    { label: "Jul", amount: 81000 },
  ];
  const total = points.reduce((sum, point) => sum + point.amount, 0);
  return { total, changePercent: 12.5, points };
}

export function getLowStockItems(): LowStockItem[] {
  return mockLowStock.filter((item) => item.quantity <= item.reorderLevel);
}
