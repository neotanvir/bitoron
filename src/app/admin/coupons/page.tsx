import AdminPageHeader from "@/components/admin/AdminPageHeader";
import CouponsManager from "@/components/admin/coupons/CouponsManager";

export const metadata = {
  title: "Coupons | Bitoron.bd",
};

export default function AdminCouponsPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Coupons"
        description="Create and manage discount codes."
      />
      <CouponsManager />
    </div>
  );
}
