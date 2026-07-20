import { ShoppingBag, Store, Users, Wallet } from "lucide-react";
import { formatTaka } from "@/lib/format";
import {
  mockCustomers,
  mockLowStock,
  mockOrders,
  mockResellers,
} from "./mockData";
import type { DashboardStat, LowStockItem, RevenueSummary } from "./types";

/**
 * Dashboard aggregates. These are not part of the repository interfaces
 * (they're read-model projections), so they are computed directly from the
 * mock data; a real implementation would back them with SQL aggregates.
 */

export function getDashboardStats(): DashboardStat[] {
  const revenue = mockOrders
    .filter((order) => order.status !== "CANCELLED")
    .reduce((sum, order) => sum + order.grandTotal, 0);
  const activeResellers = mockResellers.filter((reseller) => reseller.status === "ACTIVE").length;

  return [
    {
      id: "revenue",
      label: "Total Revenue",
      value: formatTaka(revenue),
      deltaLabel: "+12% vs last month",
      trend: "up",
      icon: Wallet,
    },
    {
      id: "orders",
      label: "Orders",
      value: String(mockOrders.length),
      deltaLabel: "+8% vs last month",
      trend: "up",
      icon: ShoppingBag,
    },
    {
      id: "customers",
      label: "Customers",
      value: String(mockCustomers.length),
      deltaLabel: "+5% vs last month",
      trend: "up",
      icon: Users,
    },
    {
      id: "resellers",
      label: "Active Resellers",
      value: String(activeResellers),
      deltaLabel: "+2 this month",
      trend: "up",
      icon: Store,
    },
  ];
}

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
