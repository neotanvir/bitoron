"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductForm from "@/components/admin/products/ProductForm";
import { useToast } from "@/components/ui/ToastProvider";
import {
  updateAdminProductAction,
  type AdminProductDetail,
} from "@/app/actions/admin/catalogActions";
import type { ProductFormValues } from "@/lib/admin/products";
import type { ProductStatus } from "@prisma/client";

interface EditProductClientProps {
  product: AdminProductDetail;
  categories: Array<{ id: string; name: string }>;
  brands: Array<{ id: string; name: string }>;
  /** Current homepage rail membership, read server-side from HomepageProductPlacement. */
  placements: Record<string, { enabled: boolean; priority: number }>;
}

export default function EditProductClient({ product, categories, brands, placements }: EditProductClientProps) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  const initialValues: ProductFormValues = {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    barcode: "",
    brandId: product.brandId ?? "",
    categoryId: product.categoryId,
    productType: product.productType,
    attributes: product.attributes,
    variants: product.variants.map((v) => ({
      id: v.id,
      name: Object.values(v.attributes).join(" / ") || v.name,
      sku: v.sku,
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      cost: v.cost,
      resellerPrice: v.resellerPrice,
      stock: v.stock,
      attributes: v.attributes,
      imageUrl: v.imageUrl,
      mediaAssetId: v.mediaAssetId,
      isDefault: v.isDefault,
    })),
    costPrice: String(product.cost),
    minSellingPrice: String(product.minSellingPrice),
    sellingPrice: String(product.price),
    resellerPrice: product.resellerPrice != null ? String(product.resellerPrice) : "",
    isAvailableForCustomers: product.isAvailableForCustomers,
    isAvailableForResellers: product.isAvailableForResellers,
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
    description: product.description,
    images: product.images,
    seoTitle: "",
    seoDescription: "",
    homepagePlacements: (["TRENDING", "FEATURED", "BEST_SELLING"] as const).map((section) => ({
      section,
      enabled: placements[section]?.enabled ?? false,
      priority: String(placements[section]?.priority ?? 1),
    })),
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
          productId={product.id}
          onSubmit={async (input) => {
            setError(null);
            try {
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
                resellerPrice: input.resellerPrice ?? null,
                isAvailableForCustomers: input.isAvailableForCustomers,
                isAvailableForResellers: input.isAvailableForResellers,
                compareAtPrice: input.compareAtPrice,
                stockQuantity: input.stock,
                status: input.status as ProductStatus,
                images: input.images.map((image) => ({
                  id: image.id,
                  url: image.url,
                  name: image.name,
                  mediaAssetId: image.mediaAssetId,
                })),
                homepagePlacements: input.homepagePlacements,
                variants:
                  input.productType === "VARIABLE" && (input.variants?.length ?? 0) > 0
                    ? input.variants!.map((v) => ({
                        sku: v.sku,
                        name: v.name,
                        price: v.price,
                        cost: v.cost,
                        compareAtPrice: v.compareAtPrice,
                        stock: v.stock,
                        attributes: v.attributes,
                        imageUrl: v.imageUrl,
                        mediaAssetId: v.mediaAssetId,
                        isDefault: v.isDefault,
                      }))
                    : undefined,
              });

              if (!res.success) {
                const message = res.error || "Failed to update product. Please try again.";
                setError(message);
                toast.error(message);
                return;
              }

              toast.success("Product updated successfully.");
              router.push("/admin/products");
            } catch (err) {
              console.error("[EditProductClient] update failed:", err);
              const message = "Failed to update product. Please try again.";
              setError(message);
              toast.error(message);
            }
          }}
          onSaveDraft={async (input) => {
            setError(null);
            try {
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
                resellerPrice: input.resellerPrice ?? null,
                isAvailableForCustomers: input.isAvailableForCustomers,
                isAvailableForResellers: input.isAvailableForResellers,
                compareAtPrice: input.compareAtPrice,
                stockQuantity: input.stock,
                images: input.images.map((image) => ({
                  id: image.id,
                  url: image.url,
                  name: image.name,
                  mediaAssetId: image.mediaAssetId,
                })),
                homepagePlacements: input.homepagePlacements,
                variants:
                  input.productType === "VARIABLE" && (input.variants?.length ?? 0) > 0
                    ? input.variants!.map((v) => ({
                        sku: v.sku,
                        name: v.name,
                        price: v.price,
                        cost: v.cost,
                        compareAtPrice: v.compareAtPrice,
                        stock: v.stock,
                        attributes: v.attributes,
                        imageUrl: v.imageUrl,
                        mediaAssetId: v.mediaAssetId,
                        isDefault: v.isDefault,
                      }))
                    : undefined,
                saveAsDraft: true,
              });

              if (!res.success) {
                const message = res.error || "Failed to save draft. Please try again.";
                setError(message);
                toast.error(message);
                return;
              }

              toast.success("Draft saved successfully.");
              router.push("/admin/products");
            } catch (err) {
              console.error("[EditProductClient] draft save failed:", err);
              const message = "Failed to save draft. Please try again.";
              setError(message);
              toast.error(message);
            }
          }}
        />
      </div>
    </div>
  );
}
