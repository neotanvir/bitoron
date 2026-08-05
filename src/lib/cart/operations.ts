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

/**
 * Adapts a catalog `Product` into the denormalized `CartProduct` snapshot the
 * cart stores. Keeps the cart decoupled from the catalog's full shape.
 */
export function toCartProduct(product: Product): CartProduct {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    price: product.price,
    originalPrice: product.originalPrice,
    profit: product.profit,
    image: product.images[0],
    tone: product.tone,
    inStock: product.inStock,
  };
}

/**
 * Adds a product to the cart. If the line already exists, its quantity is
 * increased (clamped to the max); otherwise a new line is appended. Returns a
 * new array — inputs are never mutated.
 */
export function addItem(
  items: CartItem[],
  product: CartProduct,
  quantity: number = 1,
): CartItem[] {
  const qty = clampCartQuantity(quantity);
  const existing = items.find((item) => item.product.id === product.id);

  if (existing) {
    return items.map((item) =>
      item.product.id === product.id
        ? { ...item, quantity: clampCartQuantity(item.quantity + qty) }
        : item,
    );
  }

  return [...items, { product, quantity: qty }];
}

/** Removes a line by product id. */
export function removeItem(items: CartItem[], productId: string): CartItem[] {
  return items.filter((item) => item.product.id !== productId);
}

/** Sets an exact quantity for a line (clamped). */
export function updateItemQuantity(
  items: CartItem[],
  productId: string,
  quantity: number,
): CartItem[] {
  const qty = clampCartQuantity(quantity);
  return items.map((item) =>
    item.product.id === productId ? { ...item, quantity: qty } : item,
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
