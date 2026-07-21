import type { ProductStatus } from "@/lib/database";

/** Visual colorway for a product's generated artwork and card accents. */
export type CatalogTone = "amber" | "rose" | "sky" | "emerald" | "violet" | "orange";

/**
 * Silhouette used by the SVG art generator (`scripts/generate-demo-images.mjs`)
 * to draw a recognisable shape per product. Adding a value here requires a
 * matching shape in that script.
 */
export type ProductArt =
  | "watch"
  | "earbuds"
  | "speaker"
  | "phone"
  | "laptop"
  | "camera"
  | "lamp"
  | "fan"
  | "bottle"
  | "serum"
  | "lipstick"
  | "cream"
  | "perfume"
  | "brush"
  | "bag"
  | "wallet"
  | "shoe"
  | "shirt"
  | "sunglasses"
  | "watch-strap"
  | "cookware"
  | "blender"
  | "kettle"
  | "knife"
  | "mug"
  | "storage"
  | "pills"
  | "monitor"
  | "mask"
  | "dumbbell"
  | "yoga"
  | "ball"
  | "bicycle"
  | "stroller"
  | "toy"
  | "bottle-baby"
  | "book"
  | "pen"
  | "notebook"
  | "car-care"
  | "tyre"
  | "tools";

/**
 * One catalog entry — the single source of truth for a demo product.
 *
 * Both the storefront (`src/data/products.ts`, `productDetails.ts`) and the
 * admin repositories (`src/lib/admin/mockData.ts`) derive their models from
 * these seeds, so the two surfaces can never show a different catalog.
 * Everything here is static demo content; no field implies persistence.
 */
export interface CatalogProductSeed {
  /** URL slug and product id — unique across the catalog. */
  id: string;
  name: string;
  /** References an id in `brands.ts`. */
  brandId: string;
  /** References an id in `categories.ts`. */
  categoryId: string;
  /** Stock-keeping unit for the product's default variant. */
  sku: string;
  /** Customer-facing selling price, BDT. */
  price: number;
  /** "Was" price used to derive the discount badge, BDT. */
  originalPrice: number;
  /** Platform/supplier cost — reseller profit is `price - cost`. */
  cost: number;
  /** On-hand units for the default variant. */
  stock: number;
  /** Threshold at which the variant is flagged for restock. */
  reorderLevel: number;
  /** Average rating, 0–5. */
  rating: number;
  reviewCount: number;
  soldCount: number;
  /** Defaults to `ACTIVE` when omitted. */
  status?: ProductStatus;
  tone: CatalogTone;
  art: ProductArt;
  /** Unique, product-specific selling copy — the lead paragraph on the detail page. */
  pitch: string;
  /** Product-specific spec rows, shown above the derived generic rows. */
  specs: { label: string; value: string }[];
  /** Number of gallery images (3–5). Defaults to 4. */
  imageCount?: number;
}

export interface CatalogBrandSeed {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export interface CatalogCategorySeed {
  id: string;
  name: string;
  /** Matches the slugs used by site navigation (`src/data/navigation.ts`). */
  slug: string;
  description: string;
  position: number;
}
