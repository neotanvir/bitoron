import { mockInventory, mockProducts } from "./mockData";
import { stockStatus } from "./inventory";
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

/**
 * Products that are low or out of stock, derived from inventory via the shared
 * `stockStatus()` helper — no duplicated calculation. Each item carries its
 * computed status so the widget can render In/Low/Out badges consistently.
 */
export function getLowStockItems(): LowStockItem[] {
  const productName = new Map(mockProducts.map((product) => [product.id, product.name]));

  return mockInventory
    .map((inventory): LowStockItem => {
      const status = stockStatus({
        stock: inventory.quantity,
        reservedStock: inventory.reserved,
        reorderLevel: inventory.reorderLevel,
      });
      // Resolve the product name from the variant's productId.
      const productId = inventory.variantId.replace(/^var_/, "");
      return {
        variantId: inventory.variantId,
        productId,
        productName: productName.get(productId) ?? "Unknown product",
        sku: productId,
        quantity: inventory.quantity,
        reorderLevel: inventory.reorderLevel,
        status,
      };
    })
    .filter((item) => item.status === "LOW_STOCK" || item.status === "OUT_OF_STOCK")
    .sort((a, b) => a.quantity - b.quantity);
}
