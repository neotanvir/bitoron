"use client";

import { useRouter } from "next/navigation";
import { ShoppingCart, Zap } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import { useToast } from "@/components/ui/ToastProvider";
import type { Product } from "@/lib/types";

interface ProductCardActionsProps {
  product: Product;
}

/**
 * Per-card action row shown when `showDetails` is on (list view, related
 * products, wishlist). The "Quick View" button was removed per the bug-fix
 * sprint — the whole card is already clickable via the stretched link, so the
 * only inline actions are Add to Cart and Buy Now. Clicks stop propagation so
 * they don't double-trigger the card's navigation link.
 */
export default function ProductCardActions({ product }: ProductCardActionsProps) {
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const { success } = useToast();
  const { name, inStock } = product;

  function handleAddToCart(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    addItem(product);
    success(`Added "${name}" to cart`);
    openCart();
  }

  function handleBuyNow(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    addItem(product);
    router.push("/checkout");
  }

  return (
    <>
      <p
        className={`pointer-events-none text-xs font-semibold ${inStock ? "text-success-600" : "text-ink-400"}`}
      >
        {inStock ? "In Stock" : "Out of Stock"}
      </p>

      <div className="pointer-events-auto relative z-10 mt-auto grid grid-cols-2 gap-2 pt-2">
        <button
          type="button"
          disabled={!inStock}
          onClick={handleAddToCart}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-gray-200 bg-white px-2 text-xs font-semibold whitespace-nowrap text-ink-700 transition-all hover:border-primary-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
          aria-label={`Add ${name} to cart`}
        >
          <ShoppingCart className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Cart</span>
        </button>
        <button
          type="button"
          disabled={!inStock}
          onClick={handleBuyNow}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary-600 px-2 text-xs font-semibold whitespace-nowrap text-white transition-all hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
          aria-label={`Buy ${name} now`}
        >
          <Zap className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Buy Now</span>
        </button>
      </div>
    </>
  );
}
