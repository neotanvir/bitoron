"use client";

import { Heart, ShoppingBag, ShoppingCart } from "lucide-react";
import Button from "@/components/ui/Button";
import ShareActions from "@/components/product-details/ShareActions";
import type { ShareInput } from "@/data/product-share";

interface ProductActionsProps {
  inStock: boolean;
  onAddToCart: () => void;
  /** Optional Buy Now handler; when omitted the button is presentational. */
  onBuyNow?: () => void;
  /** Optional wishlist state + toggle. */
  wishlisted?: boolean;
  onToggleWishlist?: () => void;
  /** Optional share payload. When provided, compact share icons render. */
  share?: ShareInput;
}

/**
 * Buy Now / Add to Cart calls to action, with optional Wishlist and compact
 * Share icons. Add to Cart wires to the cart provider via `onAddToCart`;
 * Buy Now calls `onBuyNow` when provided. All actions disable when the product
 * is out of stock. Existing two-prop usage (`inStock`, `onAddToCart`) remains
 * fully supported — the new props are optional.
 */
export default function ProductActions({
  inStock,
  onAddToCart,
  onBuyNow,
  wishlisted,
  onToggleWishlist,
  share,
}: ProductActionsProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          size="lg"
          disabled={!inStock}
          onClick={onBuyNow}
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

      {(onToggleWishlist || share) && (
        <div className="flex items-center justify-between gap-3">
          {onToggleWishlist ? (
            <button
              type="button"
              onClick={onToggleWishlist}
              aria-pressed={wishlisted}
              aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
              className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink-600 transition hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <Heart
                className="size-5"
                fill={wishlisted ? "currentColor" : "none"}
                aria-hidden="true"
              />
              <span className={wishlisted ? "text-accent-500" : ""}>Wishlist</span>
            </button>
          ) : (
            <span aria-hidden="true" />
          )}

          {share && <ShareActions share={share} compact />}
        </div>
      )}
    </div>
  );
}
