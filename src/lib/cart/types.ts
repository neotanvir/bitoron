import type { Product } from "@/lib/types";

/**
 * Minimal, denormalized product snapshot stored in a cart line. It captures
 * the price/profit at the moment of adding so the cart does not depend on the
 * live catalog — mirroring how a persisted cart or order line behaves. When a
 * real backend arrives, this is the shape that maps to a cart-line row.
 */
export interface CartProduct {
  id: string;
  slug: string;
  name: string;
  brand: string;
  price: number;
  originalPrice: number;
  profit: number;
  /** Thumbnail path captured at add-to-cart time, alongside the price snapshot. */
  image: string;
  tone: Product["tone"];
  inStock: boolean;
  /** Custom selling price set by an authorized reseller on the product page. */
  resellerSellingPrice?: number;
  /**
   * Selected DB variant (`ProductVariant.id`) captured at add-to-cart time, so
   * checkout charges/deducts the exact variant the customer chose. Absent for
   * carts saved before variant threading and for variant-less products — the
   * server then resolves the product's primary variant, the pre-variant
   * behavior.
   */
  variantId?: string;
  /** Display label of the selected variant, e.g. "Red" or "XL". */
  variantLabel?: string;
}

export interface CartItem {
  product: CartProduct;
  quantity: number;
}

export interface CartTotals {
  /** Total number of units across all lines. */
  itemCount: number;
  /** Number of distinct product lines. */
  lineCount: number;
  /** Sum of current price × quantity. */
  subtotal: number;
  /** Sum of original (pre-discount) price × quantity. */
  originalSubtotal: number;
  /** originalSubtotal − subtotal. */
  savings: number;
  /** Sum of reseller profit × quantity — Bitoron's signature metric. */
  totalProfit: number;
}
