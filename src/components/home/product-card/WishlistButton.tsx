"use client";

import { useState } from "react";
import { Heart } from "lucide-react";

interface WishlistButtonProps {
  productName: string;
}

export default function WishlistButton({ productName }: WishlistButtonProps) {
  const [wishlisted, setWishlisted] = useState(false);

  return (
    <button
      type="button"
      onClick={() => setWishlisted((value) => !value)}
      aria-pressed={wishlisted}
      aria-label={
        wishlisted ? `Remove ${productName} from wishlist` : `Add ${productName} to wishlist`
      }
      className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-ink-500 shadow-sm transition-all hover:scale-110 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
    >
      <Heart
        className="size-4"
        fill={wishlisted ? "currentColor" : "none"}
        aria-hidden="true"
      />
    </button>
  );
}
