import type { ID, Money, Timestamps } from "../common";
import type { ProductStatus } from "../enums";

export interface Brand extends Timestamps {
  id: ID;
  name: string;
  /** Unique, URL-safe. */
  slug: string;
  logoUrl: string | null;
  description: string | null;
  deletedAt?: Date | null;
}

/** Hierarchical product category (self-referencing tree via `parentId`). */
export interface Category extends Timestamps {
  id: ID;
  name: string;
  /** Unique, URL-safe. */
  slug: string;
  parentId: ID | null;
  description: string | null;
  imageUrl: string | null;
  /** Manual ordering among siblings. */
  position: number;
  deletedAt?: Date | null;
}

export interface Product extends Timestamps {
  id: ID;
  name: string;
  /** Unique, URL-safe. */
  slug: string;
  description: string | null;
  brandId: ID | null;
  /** Primary category. */
  categoryId: ID;
  status: ProductStatus;
  /** Default customer-facing price. */
  price: Money;
  /** Minimum selling price floor (MSP) for reseller listing. */
  minSellingPrice?: Money;
  /** Bitoron wholesale base price. */
  basePrice?: Money;
  /** Original / "was" price for showing a discount, if any. */
  compareAtPrice: Money | null;
  /** Base cost. */
  cost: Money;
  /** Denormalized rating summary (0–5), recomputed from reviews. */
  ratingAverage: number;
  ratingCount: number;
  publishedAt: Date | null;
  deletedAt?: Date | null;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface ProductImage {
  id: ID;
  productId: ID;
  url: string;
  alt: string | null;
  position: number;
  createdAt: Date;
}

/** A purchasable variation of a product (e.g. a colour/size combination). */
export interface ProductVariant extends Timestamps {
  id: ID;
  productId: ID;
  /** Unique stock-keeping unit. */
  sku: string;
  /** Human label, e.g. "Red / L". */
  name: string;
  /** Structured option values, e.g. `{ color: "Red", size: "L" }`. */
  attributes: Record<string, string>;
  /** Overrides `Product.price` when non-null. */
  price: Money | null;
  compareAtPrice: Money | null;
  cost: Money | null;
  position: number;
}

/** Stock record for a variant (1:1). Multi-warehouse is a future extension. */
export interface Inventory extends Timestamps {
  id: ID;
  /** Unique — one inventory row per variant. */
  variantId: ID;
  /** Physical on-hand units. */
  quantity: number;
  /** Units reserved by open orders/carts (available = quantity − reserved). */
  reserved: number;
  /** Threshold at which the variant is flagged for restock. */
  reorderLevel: number;
  warehouseCode: string | null;
}
