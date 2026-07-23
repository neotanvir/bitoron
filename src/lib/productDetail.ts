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

/**
 * Named swatch fills for color-type variant options. Deliberately broader than
 * the catalog `tone` so real-world neutrals (black, white, grey) can be shown.
 * Maps to a Tailwind background class in the selector component.
 */
export type SwatchColor =
  | "amber"
  | "rose"
  | "sky"
  | "emerald"
  | "violet"
  | "orange"
  | "black"
  | "white"
  | "grey";

/** One selectable option within a variant group (e.g. a color or a size). */
export interface VariantOption {
  id: string;
  /** Display label, e.g. "Black" or "XL". */
  label: string;
  /**
   * Optional swatch fill for color-type groups. Presentational only — not used
   * to infer the variant.
   */
  swatch?: SwatchColor;
  /** On-hand units for this option; shown as "Stock: N" under the selector. */
  stock?: number;
}

/** A group of mutually exclusive options, e.g. "Color" or "Size". */
export interface VariantGroup {
  id: string;
  /** Display name, e.g. "Color". */
  name: string;
  /** How the options render: swatches for color, pills otherwise. */
  type: "color" | "size" | "option";
  options: VariantOption[];
}

/** A question/answer pair shown in the FAQ tab. */
export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

/** A downloadable marketing asset offered to resellers. */
export interface MarketingAsset {
  id: string;
  kind: "image" | "video" | "caption";
  label: string;
  /** Path the browser downloads. Caption assets are generated client-side. */
  href?: string;
}

/** Delivery and fulfilment messaging shown in the buy box. */
export interface DeliveryInfo {
  /** Human-readable ETA line, e.g. "Nationwide, 2–5 days". */
  estimate: string;
  /** Whether cash on delivery is offered for this product. */
  cashOnDelivery: boolean;
  /** Units at or below which a low-stock notice is shown. */
  lowStockThreshold: number;
}

/** Reseller-facing toolkit content for a product. */
export interface ResellerContent {
  /** Commission percentage of the selling price. */
  commissionPercent: number;
  /** Bitoron's suggested resale price (>= product price). */
  suggestedPrice: number;
  /** Ready-to-paste marketing caption for Facebook posts. */
  facebookCaption: string;
  /** Downloadable media for the reseller's own promotions. */
  marketingAssets: MarketingAsset[];
}

/**
 * Presentation content that extends a product for the detail page but is not
 * part of the catalog seed: variants, FAQs, delivery copy, and the reseller
 * kit. Authored explicitly (no inference from tone/category) and keyed by slug
 * in `src/data/productDetailContent.ts`, so it is a 1:1 swap for future CMS
 * data.
 */
export interface ProductDetailContent {
  variants: VariantGroup[];
  faqs: FaqItem[];
  delivery: DeliveryInfo;
  reseller: ResellerContent;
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
  /**
   * Storefront-only presentation content (variants, FAQs, delivery copy,
   * reseller kit). Sourced from `src/data/productDetailContent.ts`, not the
   * catalog seed or Admin.
   */
  content: ProductDetailContent;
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
 * Profit a reseller earns at a chosen selling price, given Bitoron's unit
 * cost. Guards against negative results (a price at or below cost earns 0).
 * Used by the reseller kit's editable selling-price field.
 */
export function suggestedProfit(cost: number, suggestedPrice: number): number {
  return Math.max(0, suggestedPrice - cost);
}

/** Absolute commission amount for a price at a given percentage. */
export function commissionAmount(price: number, percent: number): number {
  return Math.round((price * percent) / 100);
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
