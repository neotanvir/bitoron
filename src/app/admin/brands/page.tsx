import AdminPageHeader from "@/components/admin/AdminPageHeader";
import BrandsManager from "@/components/admin/brands/BrandsManager";
import { getAdminBrandsAction } from "@/app/actions/admin/catalogActions";

export default async function AdminBrandsPage() {
  const brandsRes = await getAdminBrandsAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Brands" description="Manage the brands you stock." />
      <BrandsManager initialBrands={brandsRes.brands} />
    </div>
  );
}
