"use client";

import { useState } from "react";
import { Heart, Package } from "lucide-react";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import RatingStars from "@/components/ui/RatingStars";
import { formatTaka } from "@/lib/format";
import type { Product } from "@/lib/types";

interface ProductCardProps {
  product: Product;
  className?: string;
}

export default function ProductCard({ product, className = "" }: ProductCardProps) {
  const [wishlisted, setWishlisted] = useState(false);

  return (
    <div
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white transition-shadow duration-200 hover:shadow-lg ${className}`}
    >
      <div className="relative">
        <PlaceholderArt
          icon={Package}
          tone={product.tone}
          className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.03]"
          iconClassName="size-10"
        />

        <span className="absolute left-3 top-3 rounded-full bg-accent-500 px-2 py-1 text-[11px] font-bold text-white">
          -{product.discountPercent}%
        </span>

        <button
          type="button"
          onClick={() => setWishlisted((value) => !value)}
          aria-pressed={wishlisted}
          aria-label={
            wishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`
          }
          className="absolute right-3 top-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-ink-500 shadow-sm transition-all hover:scale-110 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Heart
            className="size-4"
            fill={wishlisted ? "currentColor" : "none"}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-1 text-sm font-semibold text-ink-900">
          {product.name}
        </h3>

        <div className="flex items-baseline gap-2">
          <span className="text-base font-bold text-ink-900">
            {formatTaka(product.price)}
          </span>
          <span className="text-xs text-ink-400 line-through">
            {formatTaka(product.originalPrice)}
          </span>
        </div>

        <p className="text-xs font-semibold text-success-600">
          Profit {formatTaka(product.profit)}
        </p>

        <div className="mt-auto flex items-center gap-1.5 pt-1 text-xs text-ink-500">
          <RatingStars rating={product.rating} starClassName="size-3.5" />
          <span>({product.reviewCount})</span>
          <span aria-hidden="true">&bull;</span>
          <span>{product.soldCount} Sold</span>
        </div>
      </div>
    </div>
  );
}
