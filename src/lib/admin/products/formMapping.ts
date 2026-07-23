import type { AdminImage, AdminProduct, ProductInput } from "@/lib/admin/store";
import type { ProductFormValues } from "./types";

/**
 * Conversions between the string-based `ProductFormValues` the form edits and
 * the typed `AdminProduct` / `ProductInput` the store uses. Isolated here so the
 * form stays presentational and the store stays UI-agnostic.
 */

function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function productToFormValues(product: AdminProduct): ProductFormValues {
  return {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    brandId: product.brandId ?? "",
    categoryId: product.categoryId,
    costPrice: String(product.cost),
    sellingPrice: String(product.price),
    compareAtPrice: product.compareAtPrice !== null ? String(product.compareAtPrice) : "",
    status: product.status,
    stock: String(product.stock),
    reorderLevel: String(product.reorderLevel),
    description: product.description,
    images: product.images,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
  };
}

export function productFormToInput(values: ProductFormValues): ProductInput {
  const images: AdminImage[] = values.images.map((image) => ({
    id: image.id,
    url: image.url,
    name: image.name,
  }));

  return {
    name: values.name.trim(),
    slug: values.slug.trim(),
    sku: values.sku.trim(),
    brandId: values.brandId || null,
    categoryId: values.categoryId,
    status: values.status,
    cost: toNumber(values.costPrice),
    price: toNumber(values.sellingPrice),
    compareAtPrice: toNullableNumber(values.compareAtPrice),
    stock: Math.max(0, Math.round(toNumber(values.stock))),
    reorderLevel: Math.max(0, Math.round(toNumber(values.reorderLevel))),
    description: values.description.trim(),
    images,
    seoTitle: values.seoTitle.trim(),
    seoDescription: values.seoDescription.trim(),
  };
}
