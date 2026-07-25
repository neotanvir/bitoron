"use client";

import { useState } from "react";
import { ShoppingCart, ShoppingBag } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { formatTaka } from "@/lib/format";
import { MIN_QUANTITY } from "@/lib/productDetail";
import type { Product } from "@/lib/types";

interface MobilePurchaseBarProps {
  product: Product;
}

/**
 * Sticky bottom purchase bar for mobile product pages. Shows the price and two
 * large, thumb-friendly actions (Add to Cart / Buy Now) plus the wishlist
 * toggle, fixed to the viewport bottom on small screens only. Hidden on
 * `sm:` and up, where the standard desktop actions in the purchase panel
 * remain the primary CTA. Reuses the shared cart + wishlist providers.
 */
export default function MobilePurchaseBar({ product }: MobilePurchaseBarProps) {
  const { addItem, openCart } = useCart();
  const { isWishlisted, toggle } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const [busy, setBusy] = useState(false);

  function handleAddToCart() {
    addItem(product, MIN_QUANTITY);
    openCart();
  }

  function handleBuyNow() {
    setBusy(true);
    addItem(product, MIN_QUANTITY);
    // Hard navigate so the checkout route mounts cleanly with the new item.
    window.location.href = "/checkout";
  }

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-100 bg-white/95 px-3 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur sm:hidden"
      role="region"
      aria-label="Purchase actions"
    >
      <div className="flex items-center gap-2">
        {/* Price + wishlist */}
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-base font-extrabold leading-tight text-ink-900">
            {formatTaka(product.price)}
          </span>
          {product.originalPrice > product.price && (
            <span className="text-xs text-ink-400 line-through">
              {formatTaka(product.originalPrice)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => toggle(product)}
          aria-pressed={wishlisted}
          aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
          className="flex size-12 shrink-0 items-center justify-center rounded-full border border-gray-200 text-ink-500 transition hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <ShoppingBag
            className={`size-5 ${wishlisted ? "fill-current text-accent-500" : ""}`}
            aria-hidden="true"
          />
        </button>

        {/* Larger touch-target actions */}
        <button
          type="button"
          disabled={!product.inStock || busy}
          onClick={handleAddToCart}
          className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full border border-primary-600 px-4 text-sm font-bold text-primary-600 transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
        >
          <ShoppingCart className="size-5" aria-hidden="true" />
          Cart
        </button>
        <button
          type="button"
          disabled={!product.inStock || busy}
          onClick={handleBuyNow}
          className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary-600 px-4 text-sm font-bold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
        >
          <ShoppingBag className="size-5" aria-hidden="true" />
          Buy Now
        </button>
      </div>
    </div>
  );
}
