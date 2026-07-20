"use client";

import { ShoppingBag, ShoppingCart } from "lucide-react";
import Button from "@/components/ui/Button";

interface ProductActionsProps {
  inStock: boolean;
}

/**
 * Buy Now / Add to Cart calls to action. Both are presentational only — there
 * is no cart or checkout backend yet — but disable themselves when the
 * product is out of stock to match real behavior.
 */
export default function ProductActions({ inStock }: ProductActionsProps) {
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
        className="flex-1"
      >
        <ShoppingCart className="size-5" aria-hidden="true" />
        Add to Cart
      </Button>
    </div>
  );
}
