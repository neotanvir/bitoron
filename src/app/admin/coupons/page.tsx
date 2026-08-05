import AdminPageHeader from "@/components/admin/AdminPageHeader";
import CouponsManager from "@/components/admin/coupons/CouponsManager";
import { getAdminCouponsAction } from "@/app/actions/admin/couponActions";

export const metadata = {
  title: "Coupons | Bitoron.bd",
};

export default async function AdminCouponsPage() {
  const couponsRes = await getAdminCouponsAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Coupons"
        description="Create and manage discount codes."
      />
      <CouponsManager initialCoupons={couponsRes.coupons} />
    </div>
  );
}
