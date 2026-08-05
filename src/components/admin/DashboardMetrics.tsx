"use client";

import { useMemo, useState } from "react";
import { ShoppingBag, TrendingUp, Users, Wallet } from "lucide-react";
import StatCard from "@/components/admin/StatCard";
import DateRangePicker from "@/components/admin/DateRangePicker";
import { formatTaka } from "@/lib/format";
import { computeRange, inRange, previousRange, type DateRange } from "@/lib/admin";
import { orderGrandTotal, useOrders } from "@/lib/admin/store";
import type { AdminOrder } from "@/lib/admin/store";
import type { DashboardStat, StatTrend } from "@/lib/admin";

interface Metrics {
  revenue: number;
  orders: number;
  customers: number;
  aov: number;
}

function aggregate(orders: AdminOrder[], start: Date, end: Date): Metrics {
  const inWindow = orders.filter(
    (order) => order.status !== "CANCELLED" && inRange(order.createdAt, start, end),
  );
  const revenue = inWindow.reduce((sum, order) => sum + orderGrandTotal(order), 0);
  const customers = new Set(
    inWindow.map((order) => order.customerId ?? `guest:${order.phone}`),
  ).size;
  return {
    revenue,
    orders: inWindow.length,
    customers,
    aov: inWindow.length ? Math.round(revenue / inWindow.length) : 0,
  };
}

function delta(current: number, previous: number): { label: string; trend: StatTrend } {
  if (previous === 0) {
    return current > 0 ? { label: "New activity", trend: "up" } : { label: "No prior data", trend: "neutral" };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return {
    label: `${pct >= 0 ? "+" : ""}${pct}% vs previous period`,
    trend: pct > 0 ? "up" : pct < 0 ? "down" : "neutral",
  };
}

export default function DashboardMetrics({
  initialOrders,
}: {
  initialOrders?: AdminOrder[];
} = {}) {
  const hookOrders = useOrders();
  const orders = initialOrders ?? hookOrders;
  const [range, setRange] = useState<DateRange>(() => computeRange("today"));

  const stats = useMemo<DashboardStat[]>(() => {
    const current = aggregate(orders, range.start, range.end);
    const prev = previousRange(range);
    const previous = aggregate(orders, prev.start, prev.end);

    const revenueDelta = delta(current.revenue, previous.revenue);
    const ordersDelta = delta(current.orders, previous.orders);
    const customersDelta = delta(current.customers, previous.customers);
    const aovDelta = delta(current.aov, previous.aov);

    return [
      {
        id: "revenue",
        label: "Revenue",
        value: formatTaka(current.revenue),
        deltaLabel: revenueDelta.label,
        trend: revenueDelta.trend,
        icon: Wallet,
        // No dedicated reports/sales page exists yet — orders is where
        // revenue is actually generated and reviewed today.
        href: "/admin/orders",
      },
      {
        id: "orders",
        label: "Orders",
        value: String(current.orders),
        deltaLabel: ordersDelta.label,
        trend: ordersDelta.trend,
        icon: ShoppingBag,
        href: "/admin/orders",
      },
      {
        id: "aov",
        label: "Avg Order Value",
        value: formatTaka(current.aov),
        deltaLabel: aovDelta.label,
        trend: aovDelta.trend,
        icon: TrendingUp,
        href: "/admin/orders",
      },
      {
        id: "customers",
        label: "Customers",
        value: String(current.customers),
        deltaLabel: customersDelta.label,
        trend: customersDelta.trend,
        icon: Users,
        href: "/admin/customers",
      },
    ];
  }, [orders, range]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink-900 sm:text-2xl">Dashboard</h1>
          <p className="mt-1 text-sm text-ink-500">
            Performance for <span className="font-medium text-ink-700">{range.label}</span>.
          </p>
        </div>
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </div>
    </div>
  );
}
