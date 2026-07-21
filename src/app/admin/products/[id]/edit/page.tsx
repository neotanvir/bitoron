import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductForm from "@/components/admin/products/ProductForm";
import {
  getAdminProductDetail,
  getBrandOptions,
  getCategoryOptions,
  productDetailToFormValues,
} from "@/lib/admin/products";

interface EditAdminProductPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditAdminProductPage({ params }: EditAdminProductPageProps) {
  const { id } = await params;
  const [product, brands, categories] = await Promise.all([
    getAdminProductDetail(id),
    getBrandOptions(),
    getCategoryOptions(),
  ]);
  if (!product) notFound();

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={`/admin/products/${id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Product
      </Link>

      <AdminPageHeader title={`Edit "${product.name}"`} description={`/${product.slug}`} />

      <div className="rounded-2xl border border-gray-100 bg-white p-6">
        <ProductForm
          initialValues={productDetailToFormValues(product)}
          brands={brands}
          categories={categories}
          submitLabel="Save Changes"
          cancelHref={`/admin/products/${id}`}
        />
      </div>
    </div>
  );
}
