"use client";

import { ShoppingCart } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";

/**
 * Header cart control. Opens the cart drawer and shows a live item-count
 * badge. The badge only renders once there are items, so server and first
 * client render match (the cart hydrates from localStorage after mount).
 */
export default function CartHeaderButton() {
  const { totals, openCart } = useCart();
  const count = totals.itemCount;

  return (
    <button
      type="button"
      onClick={openCart}
      aria-label={`Open cart (${count} ${count === 1 ? "item" : "items"})`}
      className="group relative flex flex-col items-center gap-0.5 text-ink-700 transition-colors hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-600 rounded-lg outline-none"
    >
      <span className="relative">
        <ShoppingCart className="size-5" aria-hidden="true" />
        {count > 0 && (
          <span
            className="absolute -right-2 -top-2 flex size-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-semibold text-white transition-transform group-hover:scale-110"
            aria-hidden="true"
          >
            {count}
          </span>
        )}
      </span>
      <span className="hidden text-[11px] font-medium sm:inline">Cart</span>
    </button>
  );
}
