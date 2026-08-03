"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductForm from "@/components/admin/products/ProductForm";
import {
  updateAdminProductAction,
  type AdminProductListItem,
} from "@/app/actions/admin/catalogActions";
import type { ProductFormValues } from "@/lib/admin/products";
import type { ProductStatus } from "@prisma/client";

interface EditProductClientProps {
  product: AdminProductListItem;
  categories: Array<{ id: string; name: string }>;
  brands: Array<{ id: string; name: string }>;
}

export default function EditProductClient({ product, categories, brands }: EditProductClientProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const initialValues: ProductFormValues = {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    barcode: "",
    brandId: product.brandId ?? "",
    categoryId: product.categoryId,
    productType: "SIMPLE",
    attributes: [],
    variants: [],
    costPrice: String(product.cost),
    minSellingPrice: String(product.minSellingPrice),
    sellingPrice: String(product.price),
    compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : "",
    status: product.status as ProductStatus,
    stock: String(product.stockQuantity),
    reservedStock: "0",
    reorderLevel: "5",
    weight: "",
    length: "",
    width: "",
    height: "",
    tags: "",
    description: "",
    images: product.imageUrl ? [{ id: "img_1", url: product.imageUrl, name: "Product Image" }] : [],
    seoTitle: "",
    seoDescription: "",
  };

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Products
      </Link>

      <AdminPageHeader title={`Edit “${product.name}”`} description={`/${product.slug}`} />

      {error ? (
        <div className="rounded-xl bg-danger-50 p-4 text-sm font-medium text-danger-700" role="alert">
          {error}
        </div>
      ) : null}

      <div className="rounded-2xl border border-gray-100 bg-white p-6">
        <ProductForm
          initialValues={initialValues}
          brands={brands}
          categories={categories}
          submitLabel="Save Changes"
          cancelHref="/admin/products"
          onSubmit={async (input) => {
            setError(null);
            const res = await updateAdminProductAction({
              id: product.id,
              name: input.name,
              slug: input.slug,
              sku: input.sku,
              categoryId: input.categoryId,
              brandId: input.brandId,
              description: input.description,
              price: input.price,
              minSellingPrice: input.minSellingPrice ?? input.price,
              basePrice: input.cost,
              cost: input.cost,
              compareAtPrice: input.compareAtPrice,
              stockQuantity: input.stock,
              status: input.status as ProductStatus,
            });

            if (!res.success) {
              setError(res.error || "Failed to update product.");
              return;
            }
            router.push("/admin/products");
          }}
        />
      </div>
    </div>
  );
}
