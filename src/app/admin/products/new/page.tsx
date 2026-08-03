import NewProductClient from "@/components/admin/products/NewProductClient";
import { getAdminCategoriesAction, getAdminBrandsAction } from "@/app/actions/admin/catalogActions";

export default async function NewAdminProductPage() {
  const [categoriesRes, brandsRes] = await Promise.all([
    getAdminCategoriesAction(),
    getAdminBrandsAction(),
  ]);

  return (
    <NewProductClient
      categories={categoriesRes.categories.map((c) => ({ id: c.id, name: c.name }))}
      brands={brandsRes.brands.map((b) => ({ id: b.id, name: b.name }))}
    />
  );
}
