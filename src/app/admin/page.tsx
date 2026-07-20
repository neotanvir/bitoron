import AdminPageHeader from "@/components/admin/AdminPageHeader";
import StatCard from "@/components/admin/StatCard";
import RevenueSummaryWidget from "@/components/admin/widgets/RevenueSummaryWidget";
import RecentOrdersWidget from "@/components/admin/widgets/RecentOrdersWidget";
import RecentCustomersWidget from "@/components/admin/widgets/RecentCustomersWidget";
import LowStockWidget from "@/components/admin/widgets/LowStockWidget";
import NotificationPanel from "@/components/admin/widgets/NotificationPanel";
import {
  getAdminRepositories,
  getDashboardStats,
  getLowStockItems,
  getRevenueSummary,
} from "@/lib/admin";

export default async function AdminDashboardPage() {
  const repos = getAdminRepositories();
  const stats = getDashboardStats();
  const revenue = getRevenueSummary();
  const lowStock = getLowStockItems();

  const [recentOrders, allCustomers, notifications] = await Promise.all([
    repos.orders.query({ pagination: { page: 1, pageSize: 5 } }),
    repos.users.findMany({ pagination: { page: 1, pageSize: 100 } }),
    repos.notifications.findMany({ pagination: { page: 1, pageSize: 6 } }),
  ]);

  const customerName: Record<string, string> = {};
  for (const customer of allCustomers.items) {
    customerName[customer.id] = customer.name;
  }

  const recentCustomers = [...allCustomers.items]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Dashboard"
        description="An overview of your store's performance."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.id} stat={stat} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <RevenueSummaryWidget summary={revenue} />
          <RecentOrdersWidget orders={recentOrders.items} customerName={customerName} />
        </div>
        <div className="flex flex-col gap-6">
          <NotificationPanel notifications={notifications.items} />
          <LowStockWidget items={lowStock} />
          <RecentCustomersWidget customers={recentCustomers} />
        </div>
      </div>
    </div>
  );
}
