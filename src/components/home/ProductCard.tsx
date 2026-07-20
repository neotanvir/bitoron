"use client";

import { useState } from "react";
import { Eye, Heart, Package, ShoppingCart } from "lucide-react";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import RatingStars from "@/components/ui/RatingStars";
import { formatTaka } from "@/lib/format";
import type { Product } from "@/lib/types";

interface ProductCardProps {
  product: Product;
  className?: string;
  /** "list" renders a horizontal row layout for list-view grids. Defaults to the card grid layout used on the homepage. */
  layout?: "grid" | "list";
  /** Shows brand, stock status, and quick view/add to cart actions. Off by default to keep the homepage card unchanged. */
  showDetails?: boolean;
}

export default function ProductCard({
  product,
  className = "",
  layout = "grid",
  showDetails = false,
}: ProductCardProps) {
  const [wishlisted, setWishlisted] = useState(false);
  const isList = layout === "list";

  return (
    <div
      className={`group flex h-full overflow-hidden rounded-2xl border border-gray-100 bg-white transition-shadow duration-200 hover:shadow-lg ${
        isList ? "flex-row" : "flex-col"
      } ${className}`}
    >
      <div className={`relative shrink-0 ${isList ? "w-32 sm:w-48" : "w-full"}`}>
        <PlaceholderArt
          icon={Package}
          tone={product.tone}
          className={`h-full w-full transition-transform duration-300 group-hover:scale-[1.03] ${
            isList ? "" : "aspect-square"
          }`}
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
        {showDetails && (
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
            {product.brand}
          </p>
        )}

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

        <div
          className={`flex items-center gap-1.5 pt-1 text-xs text-ink-500 ${
            showDetails ? "" : "mt-auto"
          }`}
        >
          <RatingStars rating={product.rating} starClassName="size-3.5" />
          <span>({product.reviewCount})</span>
          <span aria-hidden="true">&bull;</span>
          <span>{product.soldCount} Sold</span>
        </div>

        {showDetails && (
          <>
            <p
              className={`text-xs font-semibold ${
                product.inStock ? "text-success-600" : "text-ink-400"
              }`}
            >
              {product.inStock ? "In Stock" : "Out of Stock"}
            </p>

            <div className="mt-auto flex items-center gap-2 pt-2">
              <button
                type="button"
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-gray-200 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                aria-label={`Quick view ${product.name}`}
              >
                <Eye className="size-4" aria-hidden="true" />
                Quick View
              </button>
              <button
                type="button"
                disabled={!product.inStock}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary-600 text-xs font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-50"
                aria-label={`Add ${product.name} to cart`}
              >
                <ShoppingCart className="size-4" aria-hidden="true" />
                Add to Cart
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
