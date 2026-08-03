import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductsManager from "@/components/admin/products/ProductsManager";
import {
  getAdminProductsAction,
  getAdminCategoriesAction,
  getAdminBrandsAction,
} from "@/app/actions/admin/catalogActions";

export default async function AdminProductsPage() {
  const [productsRes, categoriesRes, brandsRes] = await Promise.all([
    getAdminProductsAction(),
    getAdminCategoriesAction(),
    getAdminBrandsAction(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Products" description="Manage your product catalog." />
      <ProductsManager
        initialProducts={productsRes.products}
        categories={categoriesRes.categories.map((c) => ({ id: c.id, name: c.name }))}
        brands={brandsRes.brands.map((b) => ({ id: b.id, name: b.name }))}
      />
    </div>
  );
}
