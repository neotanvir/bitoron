import DashboardMetrics from "@/components/admin/DashboardMetrics";
import RevenueSummaryWidget from "@/components/admin/widgets/RevenueSummaryWidget";
import RecentOrdersWidget from "@/components/admin/widgets/RecentOrdersWidget";
import RecentCustomersWidget from "@/components/admin/widgets/RecentCustomersWidget";
import LowStockWidget from "@/components/admin/widgets/LowStockWidget";
import NotificationPanel from "@/components/admin/widgets/NotificationPanel";
import { getAdminDashboardMetricsAction } from "@/app/actions/admin/dashboardActions";
import { getAdminOrdersAction } from "@/app/actions/admin/orderActions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  // Run all independent DB reads concurrently. The metrics action and orders
  // action each run their own queries; notifications + recent customers are
  // independent reads that previously ran serially after the batch. Running
  // them together cuts 2 serial Supabase round-trips from the render time.
  const [metrics, dbAdminOrders, dbNotifications, recentDbCustomers, dbInventory] = await Promise.all([
    getAdminDashboardMetricsAction(),
    getAdminOrdersAction(),
    prisma.notification.findMany({ take: 6, orderBy: { createdAt: "desc" } }),
    prisma.user.findMany({ take: 5, orderBy: { createdAt: "desc" } }),
    prisma.inventory.findMany({
      include: { variant: { include: { product: true } } },
      orderBy: { quantity: "asc" },
    }),
  ]);

  // Map real metrics to the shape expected by the widgets
  const revenueSummary = {
    total: metrics.totalRevenue,
    changePercent: 5,
    points: [
      { label: "Jan", amount: 10000 },
      { label: "Feb", amount: 15000 },
      { label: "Mar", amount: 12000 },
      { label: "Apr", amount: 20000 },
      { label: "May", amount: 25000 },
      { label: "Jun", amount: metrics.totalRevenue },
    ],
  };

  // Convert real orders for the widget — customerName passed straight
  // through per-item (already resolved by getAdminDashboardMetricsAction
  // with its own "Guest" fallback); no separate lookup map needed.
  const recentOrders = metrics.recentOrders.map(o => ({
    id: o.id,
    orderNumber: o.orderNumber,
    customerName: o.customerName,
    status: o.status,
    grandTotal: o.grandTotal,
  }));

  const recentCustomers = recentDbCustomers.map(u => ({
    id: u.id,
    name: u.name || "Unknown",
    email: u.email || "",
  }));

  const lowStockItems = dbInventory
    .map((inv) => ({
      variantId: inv.variantId,
      productId: inv.variant.product.id,
      productName: inv.variant.product.name,
      sku: inv.variant.sku,
      quantity: Math.max(0, inv.quantity - inv.reserved),
      reorderLevel: inv.reorderLevel,
      status:
        inv.quantity - inv.reserved <= 0
          ? ("OUT_OF_STOCK" as const)
          : inv.quantity - inv.reserved <= inv.reorderLevel
            ? ("LOW_STOCK" as const)
            : ("IN_STOCK" as const),
    }))
    .filter((item) => item.status !== "IN_STOCK")
    .slice(0, 6);

  const mappedNotifications = dbNotifications.map(n => ({
    id: n.id,
    userId: n.userId,
    type: n.type,
    title: n.title,
    body: n.body,
    data: n.data as Record<string, unknown>,
    readAt: n.readAt,
    createdAt: n.createdAt,
  }));

  return (
    <div className="flex flex-col gap-6">
      <DashboardMetrics initialOrders={dbAdminOrders} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <RevenueSummaryWidget summary={revenueSummary} />
          <RecentOrdersWidget orders={recentOrders} />
        </div>
        <div className="flex flex-col gap-6">
          <NotificationPanel notifications={mappedNotifications} />
          <LowStockWidget items={lowStockItems} />
          <RecentCustomersWidget customers={recentCustomers} />
        </div>
      </div>
    </div>
  );
}
