"use client";

import { useState } from "react";
import { Eye, ShoppingCart } from "lucide-react";
import { useCart } from "@/components/cart/CartProvider";
import QuickViewModal from "@/components/home/product-card/QuickViewModal";
import type { Product } from "@/lib/types";

interface ProductCardActionsProps {
  product: Product;
}

export default function ProductCardActions({ product }: ProductCardActionsProps) {
  const { addItem, openCart } = useCart();
  const { name, inStock } = product;
  const [quickViewOpen, setQuickViewOpen] = useState(false);

  function handleAddToCart() {
    addItem(product);
    openCart();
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
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setQuickViewOpen(true);
          }}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-gray-200 bg-white px-2 text-xs font-semibold text-ink-700 whitespace-nowrap transition-all hover:border-primary-300 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          aria-label={`Quick view ${name}`}
        >
          <Eye className="size-3.5 shrink-0 text-ink-500" aria-hidden="true" />
          <span className="whitespace-nowrap">Quick View</span>
        </button>
        <button
          type="button"
          disabled={!inStock}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleAddToCart();
          }}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-primary-600 px-2 text-xs font-semibold text-white whitespace-nowrap transition-all hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
          aria-label={`Add ${name} to cart`}
        >
          <ShoppingCart className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Add to Cart</span>
        </button>
      </div>

      {quickViewOpen && (
        <QuickViewModal product={product} onClose={() => setQuickViewOpen(false)} />
      )}
    </>
  );
}
