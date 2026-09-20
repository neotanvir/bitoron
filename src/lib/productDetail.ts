import type { Product } from "@/lib/types";

/**
 * A single gallery image. `src` points at generated demo artwork under
 * `public/products/` (see `scripts/generate-demo-images.mjs`).
 */
export interface GalleryImage {
  id: string;
  src: string;
  alt: string;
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
  /**
   * Real `ProductVariant.id` this option maps to. Only set for DB-built groups
   * (see `buildVariantGroups`); authored content options stay display-only and
   * leave it unset, so checkout falls back to the product's primary variant.
   */
  variantId?: string;
  /** The variant's own price, when it differs from the product-level price. */
  price?: number;
  /**
   * Optional per-variant image. When set, it is shown as the FIRST gallery
   * image while this option is selected; the product's own gallery images are
   * kept and follow it. Null/undefined means "show the normal gallery".
   */
  imageUrl?: string | null;
  /** True for the product's default variant, which is pre-selected on load. */
  isDefault?: boolean;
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

/** A DB-backed variant resolved from the selector state, ready for the cart. */
export interface ResolvedVariantSelection {
  /** `ProductVariant.id` — frozen into the cart line and sent to checkout. */
  id: string;
  /** Display label, e.g. "Red" or "XL". */
  label: string;
  /** The variant's own price, when it differs from the product-level price. */
  price?: number;
}

/**
 * Resolves the currently selected option into a DB-backed variant. DB-built
 * groups (from `buildVariantGroups`) put the real `ProductVariant.id` on each
 * option; authored display groups don't, and yield undefined — in that case
 * checkout keeps its existing primary-variant fallback. The default (first)
 * option counts as selected, matching what the selector renders.
 */
export function resolveSelectedVariant(
  groups: VariantGroup[],
  selections: Record<string, string>,
): ResolvedVariantSelection | undefined {
  for (const group of groups) {
    const selectedId = selections[group.id] ?? group.options[0]?.id;
    const option = group.options.find((o) => o.id === selectedId);
    if (option?.variantId) {
      return { id: option.variantId, label: option.label, price: option.price };
    }
  }
  return undefined;
}

/**
 * Initial option selection for a product page.
 *
 * When a group contains the product's default variant, that option is
 * pre-selected. Groups without a default are left unset, so the selector falls
 * back to its existing "first option" behaviour and pages on products with no
 * default variant behave exactly as before.
 */
export function initialVariantSelections(groups: VariantGroup[]): Record<string, string> {
  const selections: Record<string, string> = {};
  for (const group of groups) {
    const preferred = group.options.find((option) => option.isDefault);
    if (preferred) selections[group.id] = preferred.id;
  }
  return selections;
}

/** The option currently selected in a group, honouring the first-option fallback. */
function selectedOption(
  groups: VariantGroup[],
  selections: Record<string, string>,
): VariantOption | undefined {
  for (const group of groups) {
    const selectedId = selections[group.id] ?? group.options[0]?.id;
    const option = group.options.find((o) => o.id === selectedId);
    if (option) return option;
  }
  return undefined;
}

/**
 * Composes the gallery shown for the current variant selection.
 *
 * - Selected variant has an image → it leads, followed by the product's own
 *   gallery. The product gallery is never replaced or truncated.
 * - Selected variant has no image → the product gallery is returned unchanged,
 *   so the normal main image is shown again.
 *
 * A variant image that already exists in the product gallery is not repeated:
 * the duplicate is dropped from its later position so the same picture never
 * appears twice.
 */
export function galleryForSelection(
  gallery: GalleryImage[],
  groups: VariantGroup[],
  selections: Record<string, string>,
): GalleryImage[] {
  const option = selectedOption(groups, selections);
  const variantImage = option?.imageUrl?.trim();
  if (!variantImage) return gallery;

  const lead: GalleryImage = {
    id: `variant-${option?.variantId ?? option?.id ?? "image"}`,
    src: variantImage,
    alt: option?.label ? `${option.label} variant image` : "Variant image",
  };
  return [lead, ...gallery.filter((image) => image.src !== variantImage)];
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

/**
 * Profit as a percentage of the selling price, rounded to a whole number.
 * Used by the reseller profit card. Guards against divide-by-zero.
 */
export function profitMargin(profit: number, price: number): number {
  if (price <= 0) return 0;
  return Math.round((profit / price) * 100);
}

/** Number of cards in the related-products rail. */
export const RELATED_PRODUCTS_LIMIT = 4;

/**
 * Composes the related-products rail from two groups that are ALREADY filtered
 * (current product excluded) and ordered (newest first): products in the same
 * category, and products from other categories used only to top the rail up
 * when the same-category group comes up short.
 *
 * Pure, and deliberately the single definition of the rail's ranking — both
 * the full-pool helper below and the storefront service's scoped two-query
 * lookup compose their results through here, so the two cannot drift.
 */
export function composeRelatedProducts(
  sameCategory: Product[],
  otherCategories: Product[],
  limit: number = RELATED_PRODUCTS_LIMIT,
): Product[] {
  if (sameCategory.length >= limit) {
    return sameCategory.slice(0, limit);
  }

  return [...sameCategory, ...otherCategories].slice(0, limit);
}

/**
 * Related products derived from a full product pool.
 *
 * Retained as the REFERENCE definition of the rail: the storefront service no
 * longer loads the whole catalog to build it, and regression tests assert the
 * scoped two-query plan returns exactly what this returns for the same data.
 * Pure — the caller supplies the pool so this stays decoupled from the data
 * layer.
 */
export function getRelatedProducts(
  pool: Product[],
  current: Pick<Product, "id" | "categorySlug">,
  limit: number = RELATED_PRODUCTS_LIMIT,
): Product[] {
  const sameCategory = pool.filter(
    (product) => product.id !== current.id && product.categorySlug === current.categorySlug,
  );

  const fillers = pool.filter(
    (product) =>
      product.id !== current.id && product.categorySlug !== current.categorySlug,
  );

  return composeRelatedProducts(sameCategory, fillers, limit);
}
