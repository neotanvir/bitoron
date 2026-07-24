import type { AdminProduct } from "@/lib/admin/store/types";

/**
 * Derived inventory status for a product. Purely computed from on-hand and
 * reserved stock — never stored — so it can never drift from the truth.
 */
export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

/** On-hand minus reserved units (never negative). */
export function availableQuantity(product: Pick<AdminProduct, "stock" | "reservedStock">): number {
  return Math.max(0, product.stock - (product.reservedStock ?? 0));
}

/**
 * Stock status from the *available* quantity and the low-stock threshold
 * (`reorderLevel`). Out-of-stock takes priority over low-stock.
 */
export function stockStatus(
  product: Pick<AdminProduct, "stock" | "reservedStock" | "reorderLevel">,
): StockStatus {
  const available = availableQuantity(product);
  if (available <= 0) return "OUT_OF_STOCK";
  if (available <= product.reorderLevel) return "LOW_STOCK";
  return "IN_STOCK";
}

/** Human label for a `StockStatus`. */
export function stockStatusLabel(status: StockStatus): string {
  switch (status) {
    case "IN_STOCK":
      return "In Stock";
    case "LOW_STOCK":
      return "Low Stock";
    case "OUT_OF_STOCK":
      return "Out of Stock";
  }
}
