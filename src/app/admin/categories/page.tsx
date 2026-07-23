import AdminPageHeader from "@/components/admin/AdminPageHeader";
import CategoriesManager from "@/components/admin/categories/CategoriesManager";

export default function AdminCategoriesPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Categories" description="Organize your catalog into categories." />
      <CategoriesManager />
    </div>
  );
}
