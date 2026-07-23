import AdminPageHeader from "@/components/admin/AdminPageHeader";
import OrdersManager from "@/components/admin/orders/OrdersManager";

export default function AdminOrdersPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Orders" description="Create, track, and manage customer orders." />
      <OrdersManager />
    </div>
  );
}
