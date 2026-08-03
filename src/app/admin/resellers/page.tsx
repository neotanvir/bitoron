import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ResellersManager from "@/components/admin/resellers/ResellersManager";
import { getAdminResellersAction } from "@/app/actions/admin/resellerAdminActions";

export const metadata = {
  title: "Resellers | Bitoron.bd",
};

export default async function AdminResellersPage() {
  const result = await getAdminResellersAction();
  const resellers = result.resellers;

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Resellers"
        description="Manage reseller accounts, earnings, and wallets."
      />
      <ResellersManager initialResellers={resellers} />
    </div>
  );
}
