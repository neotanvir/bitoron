"use client";

import { Eye, ShoppingCart } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import type { Product } from "@/lib/types";

interface ProductCardActionsProps {
  product: Product;
}

export default function ProductCardActions({ product }: ProductCardActionsProps) {
  const { addItem, openCart } = useCart();
  const { name, inStock } = product;

  function handleAddToCart() {
    addItem(product);
    openCart();
  }

  return (
    <>
      <p
        className={`text-xs font-semibold ${inStock ? "text-success-600" : "text-ink-400"}`}
      >
        {inStock ? "In Stock" : "Out of Stock"}
      </p>

      <div className="mt-auto flex items-center gap-2 pt-2">
        <button
          type="button"
          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-gray-200 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          aria-label={`Quick view ${name}`}
        >
          <Eye className="size-4" aria-hidden="true" />
          Quick View
        </button>
        <button
          type="button"
          disabled={!inStock}
          onClick={handleAddToCart}
          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary-600 text-xs font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
          aria-label={`Add ${name} to cart`}
        >
          <ShoppingCart className="size-4" aria-hidden="true" />
          Add to Cart
        </button>
      </div>
    </>
  );
}
