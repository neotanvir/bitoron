import { Package } from "lucide-react";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import WishlistButton from "@/components/home/product-card/WishlistButton";
import ProductPriceBlock from "@/components/home/product-card/ProductPriceBlock";
import ProductRatingMeta from "@/components/home/product-card/ProductRatingMeta";
import ProductCardActions from "@/components/home/product-card/ProductCardActions";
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

        <WishlistButton productName={product.name} />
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

        <ProductPriceBlock
          price={product.price}
          originalPrice={product.originalPrice}
          profit={product.profit}
        />

        <ProductRatingMeta
          rating={product.rating}
          reviewCount={product.reviewCount}
          soldCount={product.soldCount}
          className={showDetails ? "" : "mt-auto"}
        />

        {showDetails && (
          <ProductCardActions productName={product.name} inStock={product.inStock} />
        )}
      </div>
    </div>
  );
}
