import ResellerDashboardClient from "@/app/reseller/ResellerDashboardClient";
import { AdminStoreProvider } from "@/lib/admin/store";

export const metadata = {
  title: "Reseller Partner Dashboard | Bitoron.bd",
  description: "Track your referral sales, available balance, pending settlements, and submit payout requests.",
};

export default function ResellerPage() {
  return (
    <AdminStoreProvider>
      <ResellerDashboardClient />
    </AdminStoreProvider>
  );
}
