import type { Product } from "@/lib/types";
import type { CartItem, CartProduct, CartTotals } from "./types";

export const CART_MIN_QUANTITY = 1;
export const CART_MAX_QUANTITY = 99;

/** Clamps a quantity into the allowed range and coerces NaN to the minimum. */
export function clampCartQuantity(
  value: number,
  min: number = CART_MIN_QUANTITY,
  max: number = CART_MAX_QUANTITY,
): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** A DB-backed variant selected on the product page. */
export interface SelectedCartVariant {
  /** `ProductVariant.id` — sent to checkout so the exact variant is charged. */
  id: string;
  /** Display label, e.g. "Red" or "XL". */
  label?: string;
  /** Variant's own price, when it differs from the product-level price. */
  price?: number;
}

/**
 * True when a cart line is the same purchasable entity the caller is addressing
 * — same product AND same variant. A missing `variantId` (pre-variant carts and
 * variant-less products) only matches another missing one, so legacy lines keep
 * behaving exactly as before.
 */
function lineMatches(item: CartItem, productId: string, variantId?: string): boolean {
  return item.product.id === productId && (item.product.variantId ?? undefined) === variantId;
}

/**
 * Adapts a catalog `Product` into the denormalized `CartProduct` snapshot the
 * cart stores. Keeps the cart decoupled from the catalog's full shape. When a
 * DB-backed variant was selected, its id/label/price are frozen into the
 * snapshot alongside the product data.
 */
export function toCartProduct(
  product: Product,
  resellerSellingPrice?: number,
  variant?: SelectedCartVariant,
): CartProduct {
  const basePrice = variant?.price ?? product.price;
  const mspFloor = product.minSellingPrice || basePrice;
  const isCustomResellerPrice =
    typeof resellerSellingPrice === "number" &&
    !Number.isNaN(resellerSellingPrice) &&
    resellerSellingPrice >= mspFloor;

  const effectivePrice = isCustomResellerPrice ? resellerSellingPrice : basePrice;
  const resellerCost = product.resellerCost ?? Math.max(0, product.price - product.profit);
  const effectiveProfit = isCustomResellerPrice
    ? Math.max(0, resellerSellingPrice - resellerCost)
    : product.profit;

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    price: effectivePrice,
    originalPrice: product.originalPrice,
    profit: effectiveProfit,
    image: product.images[0],
    tone: product.tone,
    inStock: product.inStock,
    resellerSellingPrice: isCustomResellerPrice ? resellerSellingPrice : undefined,
    variantId: variant?.id,
    variantLabel: variant?.label,
  };
}

/**
 * Adds a product to the cart. If a line for the same product+variant already
 * exists, its quantity is increased (clamped to the max); otherwise a new line
 * is appended — so the same product in two variants is two separate lines.
 * Returns a new array — inputs are never mutated.
 */
export function addItem(
  items: CartItem[],
  product: CartProduct,
  quantity: number = 1,
): CartItem[] {
  const qty = clampCartQuantity(quantity);
  const existing = items.find((item) => lineMatches(item, product.id, product.variantId));

  if (existing) {
    return items.map((item) =>
      lineMatches(item, product.id, product.variantId)
        ? { ...item, quantity: clampCartQuantity(item.quantity + qty) }
        : item,
    );
  }

  return [...items, { product, quantity: qty }];
}

/** Removes a line by product id (and variant id, when the line carries one). */
export function removeItem(items: CartItem[], productId: string, variantId?: string): CartItem[] {
  return items.filter((item) => !lineMatches(item, productId, variantId));
}

/** Sets an exact quantity for a line (clamped), addressed by product+variant. */
export function updateItemQuantity(
  items: CartItem[],
  productId: string,
  quantity: number,
  variantId?: string,
): CartItem[] {
  const qty = clampCartQuantity(quantity);
  return items.map((item) =>
    lineMatches(item, productId, variantId) ? { ...item, quantity: qty } : item,
  );
}

/** Empties the cart. */
export function clearItems(): CartItem[] {
  return [];
}

/** Derives the money/quantity totals for a set of cart lines. */
export function calculateTotals(items: CartItem[]): CartTotals {
  const totals = items.reduce<CartTotals>(
    (acc, { product, quantity }) => {
      acc.itemCount += quantity;
      acc.lineCount += 1;
      acc.subtotal += product.price * quantity;
      acc.originalSubtotal += product.originalPrice * quantity;
      acc.totalProfit += product.profit * quantity;
      return acc;
    },
    {
      itemCount: 0,
      lineCount: 0,
      subtotal: 0,
      originalSubtotal: 0,
      savings: 0,
      totalProfit: 0,
    },
  );

  totals.savings = totals.originalSubtotal - totals.subtotal;
  return totals;
}
