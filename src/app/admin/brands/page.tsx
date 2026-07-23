import AdminPageHeader from "@/components/admin/AdminPageHeader";
import BrandsManager from "@/components/admin/brands/BrandsManager";

export default function AdminBrandsPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Brands" description="Manage the brands you stock." />
      <BrandsManager />
    </div>
  );
}
