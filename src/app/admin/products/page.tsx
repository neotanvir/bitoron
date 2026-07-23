import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductsManager from "@/components/admin/products/ProductsManager";

export default function AdminProductsPage() {
  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader title="Products" description="Manage your product catalog." />
      <ProductsManager />
    </div>
  );
}
