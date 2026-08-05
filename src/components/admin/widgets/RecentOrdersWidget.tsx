import Link from "next/link";
import { formatTaka } from "@/lib/format";
import WidgetCard from "@/components/admin/WidgetCard";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";


interface RecentOrdersWidgetProps {
  orders: {
    id: string;
    orderNumber: string;
    userId: string;
    status: string;
    grandTotal: number;
  }[];
  customerName: Record<string, string>;
}

export default function RecentOrdersWidget({ orders, customerName }: RecentOrdersWidgetProps) {
  return (
    <WidgetCard title="Recent Orders" action={{ label: "View all", href: "/admin/orders" }}>
      <ul className="flex flex-col divide-y divide-gray-50">
        {orders.map((order) => (
          <li key={order.id}>
            <Link
              href={`/admin/orders?orderId=${order.id}`}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 transition-colors hover:bg-gray-50/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-900">{order.orderNumber}</p>
                <p className="truncate text-xs text-ink-400">
                  {customerName[order.userId] ?? "Unknown"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Badge tone={statusTone(order.status)}>{humanizeStatus(order.status)}</Badge>
                <span className="text-sm font-semibold text-ink-900">
                  {formatTaka(order.grandTotal)}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </WidgetCard>
  );
}
