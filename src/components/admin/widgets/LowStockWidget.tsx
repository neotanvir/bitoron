import Link from "next/link";
import WidgetCard from "@/components/admin/WidgetCard";
import Badge, { type BadgeTone } from "@/components/admin/Badge";
import { stockStatusLabel } from "@/lib/admin";
import type { LowStockItem, StockStatus } from "@/lib/admin";

/** Badge tone for each stock status. */
const STATUS_TONE: Record<StockStatus, BadgeTone> = {
  IN_STOCK: "green",
  LOW_STOCK: "amber",
  OUT_OF_STOCK: "red",
};

interface LowStockWidgetProps {
  items: LowStockItem[];
}

export default function LowStockWidget({ items }: LowStockWidgetProps) {
  return (
    <WidgetCard title="Low Stock" action={{ label: "Products", href: "/admin/products" }}>
      {items.length === 0 ? (
        <p className="text-sm text-ink-400">Everything is well stocked.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-50">
          {items.map((item) => (
            <li key={item.variantId}>
              <Link
                href={`/admin/products/${item.productId}`}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 transition-colors hover:bg-gray-50/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-900">{item.productName}</p>
                  <p className="text-xs text-ink-400">{item.sku}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-ink-400">
                    {item.quantity} / {item.reorderLevel}
                  </span>
                  <Badge tone={STATUS_TONE[item.status]}>
                    {stockStatusLabel(item.status)}
                  </Badge>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}
