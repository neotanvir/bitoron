import type { Product } from "@/lib/types";

/**
 * A single gallery image. `src` points at generated demo artwork under
 * `public/products/` (see `scripts/generate-demo-images.mjs`); `tone` is kept
 * as a colour fallback and for card accents.
 */
export interface GalleryImage {
  id: string;
  src: string;
  alt: string;
  tone: Product["tone"];
}

export interface Specification {
  label: string;
  value: string;
}

/** A customer review shown on the product detail page. */
export interface ProductReview {
  id: string;
  author: string;
  rating: number;
  title: string;
  body: string;
  /** Pre-formatted for stable server/client rendering. */
  date: string;
  verifiedPurchase: boolean;
}

/**
 * Presentation-facing detail model. Extends the catalog `Product` with the
 * extra fields a detail page needs (long-form copy, a gallery, a spec table,
 * and reviews). Kept separate from `Product` so the listing/card code is
 * unaffected.
 */
export interface ProductDetail extends Product {
  description: string;
  gallery: GalleryImage[];
  specifications: Specification[];
  reviews: ProductReview[];
}

export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 99;

/** Clamps a requested quantity into the allowed range and coerces NaN to the minimum. */
export function clampQuantity(
  value: number,
  min: number = MIN_QUANTITY,
  max: number = MAX_QUANTITY,
): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** Total line price for a given unit price and quantity. */
export function lineTotal(price: number, quantity: number): number {
  return price * quantity;
}

/** Total reseller profit for a given unit profit and quantity. */
export function totalProfit(profit: number, quantity: number): number {
  return profit * quantity;
}

/**
 * Profit as a percentage of the selling price, rounded to a whole number.
 * Used by the reseller profit card. Guards against divide-by-zero.
 */
export function profitMargin(profit: number, price: number): number {
  if (price <= 0) return 0;
  return Math.round((profit / price) * 100);
}

/**
 * Related products for a detail page: same category first (excluding the
 * current product), topped up with other products if there aren't enough,
 * capped at `limit`. Pure — the caller supplies the product pool so this
 * stays decoupled from the data layer.
 */
export function getRelatedProducts(
  pool: Product[],
  current: Product,
  limit: number = 4,
): Product[] {
  const sameCategory = pool.filter(
    (product) => product.id !== current.id && product.categorySlug === current.categorySlug,
  );

  if (sameCategory.length >= limit) {
    return sameCategory.slice(0, limit);
  }

  const fillers = pool.filter(
    (product) =>
      product.id !== current.id && product.categorySlug !== current.categorySlug,
  );

  return [...sameCategory, ...fillers].slice(0, limit);
}
