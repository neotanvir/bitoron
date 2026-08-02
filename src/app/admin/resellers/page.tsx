import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ResellersManager from "@/components/admin/resellers/ResellersManager";

export const metadata = {
  title: "Resellers | Bitoron.bd",
};

export default function AdminResellersPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Resellers"
        description="Manage reseller accounts, earnings, and wallets."
      />
      <ResellersManager />
    </div>
  );
}
