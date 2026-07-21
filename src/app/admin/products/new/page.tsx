import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductForm from "@/components/admin/products/ProductForm";
import { EMPTY_PRODUCT_FORM_VALUES, getBrandOptions, getCategoryOptions } from "@/lib/admin/products";

export default async function NewAdminProductPage() {
  const [brands, categories] = await Promise.all([getBrandOptions(), getCategoryOptions()]);

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Products
      </Link>

      <AdminPageHeader title="Add Product" description="Create a new catalog entry." />

      <div className="rounded-2xl border border-gray-100 bg-white p-6">
        <ProductForm
          initialValues={EMPTY_PRODUCT_FORM_VALUES}
          brands={brands}
          categories={categories}
          submitLabel="Create Product"
          cancelHref="/admin/products"
        />
      </div>
    </div>
  );
}
