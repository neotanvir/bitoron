import WidgetCard from "@/components/admin/WidgetCard";
import Badge from "@/components/admin/Badge";
import type { LowStockItem } from "@/lib/admin";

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
            <li
              key={item.variantId}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink-900">{item.productName}</p>
                <p className="text-xs text-ink-400">{item.sku}</p>
              </div>
              <Badge tone={item.quantity === 0 ? "red" : "amber"}>
                {item.quantity} / {item.reorderLevel}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}
