import AdminPageHeader from "@/components/admin/AdminPageHeader";
import OrdersManager from "@/components/admin/orders/OrdersManager";
import { getAdminOrdersAction } from "@/app/actions/admin/orderActions";

export default async function AdminOrdersPage() {
  const orders = await getAdminOrdersAction();
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Orders" description="Create, track, and manage customer orders." />
      <OrdersManager initialOrders={orders} />
    </div>
  );
}
