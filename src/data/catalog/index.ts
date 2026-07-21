import { electronicsProducts } from "./products.electronics";
import { beautyProducts } from "./products.beauty";
import { fashionProducts } from "./products.fashion";
import { homeProducts } from "./products.home";
import { healthProducts } from "./products.health";
import { sportsProducts } from "./products.sports";
import { babyProducts } from "./products.baby";
import { booksProducts } from "./products.books";
import { automotiveProducts } from "./products.automotive";
import type { CatalogProductSeed } from "./types";

export * from "./types";
export { catalogBrands, brandNameFor } from "./brands";
export { catalogCategories, categorySlugFor, categoryNameFor } from "./categories";

/**
 * The complete demo catalog — the single source of truth consumed by both the
 * storefront (`src/data/products.ts`, `src/data/productDetails.ts`) and the
 * admin repositories (`src/lib/admin/mockData.ts`). All content is static.
 */
export const catalogProducts: CatalogProductSeed[] = [
  ...electronicsProducts,
  ...beautyProducts,
  ...fashionProducts,
  ...homeProducts,
  ...healthProducts,
  ...sportsProducts,
  ...babyProducts,
  ...booksProducts,
  ...automotiveProducts,
];

const DEFAULT_IMAGE_COUNT = 4;

/** Discount badge percentage, derived from the seed's price pair. */
export function discountPercentFor(seed: CatalogProductSeed): number {
  if (seed.originalPrice <= 0 || seed.originalPrice <= seed.price) return 0;
  return Math.round(((seed.originalPrice - seed.price) / seed.originalPrice) * 100);
}

/** Reseller profit per unit — selling price minus platform cost. */
export function profitFor(seed: CatalogProductSeed): number {
  return seed.price - seed.cost;
}

/** Whether the product is purchasable: has stock and is not archived/out of stock. */
export function inStockFor(seed: CatalogProductSeed): boolean {
  const status = seed.status ?? "ACTIVE";
  return seed.stock > 0 && status !== "OUT_OF_STOCK" && status !== "ARCHIVED";
}

/**
 * Gallery image paths for a product. Files are generated into
 * `public/products/` by `scripts/generate-demo-images.mjs`; the naming
 * convention here is the contract between that script and the app.
 */
export function imagePathsFor(seed: CatalogProductSeed): string[] {
  const count = seed.imageCount ?? DEFAULT_IMAGE_COUNT;
  return Array.from({ length: count }, (_, index) => `/products/${seed.id}-${index + 1}.svg`);
}

/** Primary card/thumbnail image for a product. */
export function primaryImageFor(seed: CatalogProductSeed): string {
  return imagePathsFor(seed)[0];
}

const seedById = new Map(catalogProducts.map((seed) => [seed.id, seed]));

export function catalogProductById(id: string): CatalogProductSeed | undefined {
  return seedById.get(id);
}
