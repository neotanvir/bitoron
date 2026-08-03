import AdminPageHeader from "@/components/admin/AdminPageHeader";
import CategoriesManager from "@/components/admin/categories/CategoriesManager";
import { getAdminCategoriesAction } from "@/app/actions/admin/catalogActions";

export default async function AdminCategoriesPage() {
  const categoriesRes = await getAdminCategoriesAction();

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Categories" description="Organize your catalog into categories." />
      <CategoriesManager initialCategories={categoriesRes.categories} />
    </div>
  );
}
