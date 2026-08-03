import { redirect } from "next/navigation";
import ResellerDashboardClient from "@/app/reseller/ResellerDashboardClient";
import { requireRole } from "@/lib/auth/serverAuth";
import { getResellerDashboardDataAction } from "@/app/actions/reseller/profileActions";

export const metadata = {
  title: "Reseller Partner Dashboard | Bitoron.bd",
  description: "Track your sales, available balance, pending settlements, and submit payout requests.",
};

export default async function ResellerPage() {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN", "RESELLER"]);
  } catch {
    redirect("/login?redirectTo=/reseller");
  }

  const result = await getResellerDashboardDataAction();

  return <ResellerDashboardClient initialData={result.data} />;
}
