import type { AdminImage, AdminProduct, ProductDimensions, ProductInput } from "@/lib/admin/store";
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

/** Parses comma-separated tags into a trimmed, de-duplicated list. */
function parseTags(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  );
}

export function productToFormValues(product: AdminProduct): ProductFormValues {
  return {
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    barcode: product.barcode ?? "",
    brandId: product.brandId ?? "",
    categoryId: product.categoryId,
    productType: product.productType ?? "SIMPLE",
    attributes: product.attributes ?? [],
    variants: product.variants ?? [],
    costPrice: String(product.cost),
    minSellingPrice: product.minSellingPrice != null ? String(product.minSellingPrice) : String(product.price),
    sellingPrice: String(product.price),
    resellerPrice: product.resellerPrice != null ? String(product.resellerPrice) : "",
    isAvailableForCustomers: product.isAvailableForCustomers ?? true,
    isAvailableForResellers: product.isAvailableForResellers ?? true,
    compareAtPrice: product.compareAtPrice !== null ? String(product.compareAtPrice) : "",
    status: product.status,
    stock: String(product.stock),
    reservedStock: product.reservedStock != null ? String(product.reservedStock) : "",
    reorderLevel: String(product.reorderLevel),
    weight: product.weight != null ? String(product.weight) : "",
    length: product.dimensions?.length != null ? String(product.dimensions.length) : "",
    width: product.dimensions?.width != null ? String(product.dimensions.width) : "",
    height: product.dimensions?.height != null ? String(product.dimensions.height) : "",
    tags: product.tags?.join(", ") ?? "",
    description: product.description,
    images: product.images,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    // Placements are supplied separately by the edit page (they come from a
    // different table); default to "not placed" so a product is never shown as
    // a rail member it isn't.
    homepagePlacements: [
      { section: "TRENDING", enabled: false, priority: "1" },
      { section: "FEATURED", enabled: false, priority: "1" },
      { section: "BEST_SELLING", enabled: false, priority: "1" },
    ],
  };
}

export function productFormToInput(values: ProductFormValues): ProductInput {
  const images: AdminImage[] = values.images.map((image) => ({
    id: image.id,
    url: image.url,
    name: image.name,
    mediaAssetId: image.mediaAssetId,
  }));

  // Dimensions are only attached when at least one is provided.
  const length = toNullableNumber(values.length);
  const width = toNullableNumber(values.width);
  const height = toNullableNumber(values.height);
  const dimensions: ProductDimensions | undefined =
    length != null || width != null || height != null
      ? { length: length ?? 0, width: width ?? 0, height: height ?? 0 }
      : undefined;

  const reservedStock = toNullableNumber(values.reservedStock);

  return {
    name: values.name.trim(),
    slug: values.slug.trim(),
    sku: values.sku.trim(),
    barcode: values.barcode.trim() || undefined,
    brandId: values.brandId || null,
    categoryId: values.categoryId,
    status: values.status,
    productType: values.productType,
    attributes: values.attributes,
    variants: values.variants,
    cost: toNumber(values.costPrice),
    minSellingPrice: toNullableNumber(values.minSellingPrice) ?? toNumber(values.sellingPrice),
    price: toNumber(values.sellingPrice),
    resellerPrice: toNullableNumber(values.resellerPrice),
    isAvailableForCustomers: values.isAvailableForCustomers,
    isAvailableForResellers: values.isAvailableForResellers,
    compareAtPrice: toNullableNumber(values.compareAtPrice),
    stock: Math.max(0, Math.round(toNumber(values.stock))),
    reservedStock: reservedStock != null ? Math.max(0, Math.round(reservedStock)) : undefined,
    reorderLevel: Math.max(0, Math.round(toNumber(values.reorderLevel))),
    weight: toNullableNumber(values.weight) ?? undefined,
    dimensions,
    tags: parseTags(values.tags),
    description: values.description.trim(),
    images,
    seoTitle: values.seoTitle.trim(),
    seoDescription: values.seoDescription.trim(),
    homepagePlacements: values.homepagePlacements.map((placement) => ({
      section: placement.section,
      enabled: placement.enabled,
      priority: placement.priority,
    })),
  };
}
