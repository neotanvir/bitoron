"use client";

import { ShoppingBag, ShoppingCart } from "lucide-react";
import Button from "@/components/ui/Button";

interface ProductActionsProps {
  inStock: boolean;
  onAddToCart: () => void;
}

/**
 * Buy Now / Add to Cart calls to action. Add to Cart is wired to the cart
 * provider (via `onAddToCart`); Buy Now is presentational only until checkout
 * exists. Both disable themselves when the product is out of stock.
 */
export default function ProductActions({ inStock, onAddToCart }: ProductActionsProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button
        type="button"
        size="lg"
        disabled={!inStock}
        className="flex-1"
      >
        <ShoppingBag className="size-5" aria-hidden="true" />
        Buy Now
      </Button>

      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={!inStock}
        onClick={onAddToCart}
        className="flex-1"
      >
        <ShoppingCart className="size-5" aria-hidden="true" />
        Add to Cart
      </Button>
    </div>
  );
}
