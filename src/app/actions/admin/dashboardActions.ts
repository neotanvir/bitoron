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

  // NOTE: Queries run SEQUENTIALLY (not Promise.all) because production uses the
  // Supabase transaction pooler (PgBouncer) with connection_limit=1. Parallel
  // queries exceeded the single connection and timed out with
  // "Timed out fetching a new connection from the connection pool", crashing the
  // admin dashboard Server Component render. Serialize to stay within the pool.
  const revenueAgg = await prisma.order.aggregate({
    where: { status: { in: ["HOLD_APPLIED", "PROCESSING", "SHIPPED", "DELIVERED"] } },
    _sum: { grandTotal: true },
  });
  const totalOrders = await prisma.order.count();
  const activeResellers = await prisma.reseller.count({ where: { status: "ACTIVE" } });
  const pendingOrdersCount = await prisma.order.count({ where: { status: "PENDING" } });
  const statusGroups = await prisma.order.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const lowStockItems = await prisma.inventory.count({
    where: {
      quantity: { lte: prisma.inventory.fields.reorderLevel },
    },
  });
  const recentDbOrders = await prisma.order.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true, email: true } },
      shippingAddress: { select: { fullName: true } },
    },
  });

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
