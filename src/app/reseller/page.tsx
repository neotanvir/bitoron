import { redirect } from "next/navigation";
import ResellerDashboardClient from "@/app/reseller/ResellerDashboardClient";
import { AdminStoreProvider } from "@/lib/admin/store";
import { requireRole } from "@/lib/auth/serverAuth";
import { getAdminOrdersAction } from "@/app/actions/admin/orderActions";

export const metadata = {
  title: "Reseller Partner Dashboard | Bitoron.bd",
  description: "Track your referral sales, available balance, pending settlements, and submit payout requests.",
};

export default async function ResellerPage() {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN", "RESELLER"]);
  } catch {
    redirect("/login?redirectTo=/reseller");
  }

  const orders = await getAdminOrdersAction();

  return (
    <AdminStoreProvider>
      <ResellerDashboardClient initialOrders={orders} />
    </AdminStoreProvider>
  );
}
