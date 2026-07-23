"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductForm from "@/components/admin/products/ProductForm";
import { productToFormValues } from "@/lib/admin/products";
import {
  useAdminHydrated,
  useAdminService,
  useBrandOptions,
  useCategoryOptions,
  useProduct,
} from "@/lib/admin/store";

export default function EditProductClient({ id }: { id: string }) {
  const router = useRouter();
  const product = useProduct(id);
  const hydrated = useAdminHydrated();
  const service = useAdminService();
  const brands = useBrandOptions();
  const categories = useCategoryOptions();

  if (!product) {
    if (!hydrated) {
      return (
        <div className="flex items-center gap-2 py-16 text-ink-400">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <span>Loading product…</span>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4 py-10">
        <p className="text-sm text-ink-600">This product could not be found.</p>
        <Link href="/admin/products" className="text-sm font-semibold text-primary-600">
          Back to Products
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={`/admin/products/${id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Product
      </Link>

      <AdminPageHeader title={`Edit “${product.name}”`} description={`/${product.slug}`} />

      <div className="rounded-2xl border border-gray-100 bg-white p-6">
        <ProductForm
          initialValues={productToFormValues(product)}
          brands={brands}
          categories={categories}
          submitLabel="Save Changes"
          cancelHref={`/admin/products/${id}`}
          onSubmit={(input) => {
            service.products.update(id, input);
            router.push(`/admin/products/${id}`);
          }}
        />
      </div>
    </div>
  );
}
