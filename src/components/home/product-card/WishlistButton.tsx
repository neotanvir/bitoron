"use client";

import { Heart } from "lucide-react";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { useToast } from "@/components/ui/ToastProvider";
import type { Product } from "@/lib/types";

interface WishlistButtonProps {
  productName: string;
  /** The full product is needed so the wishlist can store a snapshot. */
  product: Product;
}

export default function WishlistButton({ productName, product }: WishlistButtonProps) {
  const { isWishlisted, toggle } = useWishlist();
  const { success, error } = useToast();
  const wishlisted = isWishlisted(product.id);

  return (
    <button
      type="button"
      onClick={() => {
        toggle(product);
        if (wishlisted) {
          error(`Removed "${productName}" from wishlist`);
        } else {
          success(`Added "${productName}" to wishlist`);
        }
      }}
      aria-pressed={wishlisted}
      aria-label={
        wishlisted ? `Remove ${productName} from wishlist` : `Add ${productName} to wishlist`
      }
      className="pointer-events-auto absolute right-3 top-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-ink-500 shadow-sm backdrop-blur transition-all hover:scale-110 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <Heart
        key={wishlisted ? "on" : "off"}
        className={`size-4 card-heart-pop ${wishlisted ? "text-accent-500" : ""}`}
        fill={wishlisted ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}
