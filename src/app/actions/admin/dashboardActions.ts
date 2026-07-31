"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";

export interface DashboardMetrics {
  totalRevenue: number;
  totalOrders: number;
  activeResellers: number;
  lowStockItems: number;
  pendingOrdersCount: number;
  statusBreakdown: Record<string, number>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    grandTotal: number;
    status: string;
    placedAt: Date;
  }>;
}

export async function getAdminDashboardMetricsAction(): Promise<DashboardMetrics> {
  await requireRole(["ADMIN", "SUPER_ADMIN"]);

  // Run the independent metrics queries in parallel. Safe because production
  // uses the Supabase pooler with connection_limit=5 (raised from 1), so the
  // pool can serve concurrent queries without timing out. If the pool is ever
  // reduced back to 1, revert this to sequential awaits to avoid pool-exhaustion
  // crashes.
  const [
    revenueAgg,
    totalOrders,
    activeResellers,
    pendingOrdersCount,
    statusGroups,
    lowStockItems,
    recentDbOrders,
  ] = await Promise.all([
    prisma.order.aggregate({
      where: { status: { in: ["HOLD_APPLIED", "PROCESSING", "SHIPPED", "DELIVERED"] } },
      _sum: { grandTotal: true },
    }),
    prisma.order.count(),
    prisma.reseller.count({ where: { status: "ACTIVE" } }),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.order.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.inventory.count({
      where: {
        quantity: { lte: prisma.inventory.fields.reorderLevel },
      },
    }),
    prisma.order.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true, email: true } },
        shippingAddress: { select: { fullName: true } },
      },
    }),
  ]);

  const statusBreakdown: Record<string, number> = {};
  for (const group of statusGroups) {
    statusBreakdown[group.status] = group._count._all;
  }

  const recentOrders = recentDbOrders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    customerName: o.shippingAddress?.fullName || o.user?.name || "Guest",
    grandTotal: Number(o.grandTotal),
    status: o.status,
    placedAt: o.placedAt,
  }));

  return {
    totalRevenue: Number(revenueAgg._sum.grandTotal || 0),
    totalOrders,
    activeResellers,
    lowStockItems,
    pendingOrdersCount,
    statusBreakdown,
    recentOrders,
  };
}
