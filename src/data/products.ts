import {
  brandNameFor,
  catalogCategories,
  catalogProducts,
  categorySlugFor,
  discountPercentFor,
  imagePathsFor,
  inStockFor,
  profitFor,
  type CatalogProductSeed,
} from "@/data/catalog";
import type {
  FilterOption,
  PriceRangeOption,
  Product,
  SortOption,
} from "@/lib/types";

/**
 * Storefront catalog, projected from the shared demo seed in
 * `src/data/catalog/`. The admin repositories project the same seed into
 * domain models, so both surfaces always show an identical catalog.
 */

const categoryLabels: Record<string, string> = Object.fromEntries(
  catalogCategories.map((category) => [category.slug, category.name]),
);

function toStorefrontProduct(seed: CatalogProductSeed): Product {
  return {
    id: seed.id,
    slug: seed.id,
    name: seed.name,
    brand: brandNameFor(seed.brandId),
    categorySlug: categorySlugFor(seed.categoryId),
    sku: seed.sku,
    price: seed.price,
    originalPrice: seed.originalPrice,
    discountPercent: discountPercentFor(seed),
    profit: profitFor(seed),
    resellerCost: seed.cost,
    minSellingPrice: seed.price,
    rating: seed.rating,
    reviewCount: seed.reviewCount,
    soldCount: seed.soldCount,
    inStock: inStockFor(seed),
    stock: seed.stock,
    images: imagePathsFor(seed),
    tone: seed.tone,
  };
}

/**
 * Products a customer can actually browse. Draft products are catalog entries
 * that have not been published yet, so they are excluded from the storefront
 * while remaining visible in the admin panel.
 */
export const allProducts: Product[] = catalogProducts
  .filter((seed) => (seed.status ?? "ACTIVE") !== "DRAFT" && (seed.status ?? "ACTIVE") !== "ARCHIVED")
  .map(toStorefrontProduct);

export const priceRanges: PriceRangeOption[] = [
  { id: "under-500", label: "Under ৳500", min: 0, max: 500 },
  { id: "500-1000", label: "৳500 - ৳1000", min: 500, max: 1000 },
  { id: "1000-2000", label: "৳1000 - ৳2000", min: 1000, max: 2000 },
  { id: "2000-plus", label: "৳2000 & above", min: 2000, max: null },
];

export const ratingThresholds = [4, 3, 2] as const;

export const sortOptions: SortOption[] = [
  { id: "popular", label: "Most Popular" },
  { id: "price-asc", label: "Price: Low to High" },
  { id: "price-desc", label: "Price: High to Low" },
  { id: "rating", label: "Top Rated" },
  { id: "newest", label: "Newest" },
];

function buildCategoryOptions(products: Product[]): FilterOption[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.categorySlug, (counts.get(product.categorySlug) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ id, label: categoryLabels[id] ?? id, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function buildBrandOptions(products: Product[]): FilterOption[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.brand, (counts.get(product.brand) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ id, label: id, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export const categoryOptions: FilterOption[] = buildCategoryOptions(allProducts);
export const brandOptions: FilterOption[] = buildBrandOptions(allProducts);

export const availabilityOptions: FilterOption[] = [
  {
    id: "in-stock",
    label: "In Stock",
    count: allProducts.filter((product) => product.inStock).length,
  },
  {
    id: "out-of-stock",
    label: "Out of Stock",
    count: allProducts.filter((product) => !product.inStock).length,
  },
];
