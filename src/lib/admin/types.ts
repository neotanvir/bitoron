import type { LucideIcon } from "lucide-react";
import type { StockStatus } from "./inventory";

export interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export type StatTrend = "up" | "down" | "neutral";

export interface DashboardStat {
  id: string;
  label: string;
  value: string;
  /** e.g. "+12% vs last month" */
  deltaLabel?: string;
  trend?: StatTrend;
  icon: LucideIcon;
  /** Admin route this stat drills into, if any — renders the card as a link. */
  href?: string;
}

export interface RevenuePoint {
  label: string;
  amount: number;
}

export interface RevenueSummary {
  total: number;
  changePercent: number;
  points: RevenuePoint[];
}

/** Flattened low-stock view (a real impl joins Inventory + Variant + Product). */
export interface LowStockItem {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  reorderLevel: number;
  /** Computed stock status, derived via the shared `stockStatus()` helper. */
  status: StockStatus;
}
