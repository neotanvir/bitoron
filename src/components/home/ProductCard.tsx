import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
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

/**
 * The product id doubles as its URL slug (see `getProductDetail` /
 * `generateStaticParams` in the detail route), so cards link to
 * `/products/${product.id}`.
 */
export function productDetailHref(product: Pick<Product, "id">): string {
  return `/products/${product.id}`;
}

export default function ProductCard({
  product,
  className = "",
  layout = "grid",
  showDetails = false,
}: ProductCardProps) {
  const isList = layout === "list";
  const href = productDetailHref(product);

  return (
    <div
      className={`group relative flex h-full overflow-hidden rounded-2xl border border-gray-100 bg-white transition-shadow duration-200 hover:shadow-lg ${
        isList ? "flex-row" : "flex-col"
      } ${className}`}
    >
      {/* Stretched link: covers the whole card so any non-interactive area
          navigates to the product. Wrapper containers are
          `pointer-events-none` so clicks pass through to this link; only the
          truly interactive children (Wishlist, Add to Cart, Quick View) opt
          back in with `pointer-events-auto`. */}
      <Link
        href={href}
        aria-label={`View ${product.name}`}
        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      />

      <div className={`pointer-events-none shrink-0 ${isList ? "w-32 sm:w-48" : "w-full"}`}>
        <ProductImage
          src={product.images[0]}
          alt={product.name}
          className={`h-full w-full ${isList ? "" : "aspect-square"}`}
          imageClassName="pointer-events-none transition-transform duration-300 group-hover:scale-[1.03]"
        />

        <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-accent-500 px-2 py-1 text-[11px] font-bold text-white">
          -{product.discountPercent}%
        </span>

        {/* Wishlist stays interactive above the pass-through wrapper and the
            stretched link (z-10 lifts it above the link's z-0). */}
        <div className="pointer-events-auto relative z-10">
          <WishlistButton productName={product.name} product={product} />
        </div>
      </div>

      <div className="pointer-events-none flex flex-1 flex-col gap-2 p-4">
        {showDetails && (
          <p className="pointer-events-none text-[11px] font-semibold uppercase tracking-wide text-ink-400">
            {product.brand}
          </p>
        )}

        <h3 className="line-clamp-1 text-sm font-semibold text-ink-900">
          {/* Visible name + a real link for SEO/assistive tech (the stretched
              link handles pointer navigation). */}
          <span className="pointer-events-none">{product.name}</span>
          <span className="sr-only"> — view product details</span>
        </h3>

        <div className="pointer-events-none flex flex-col gap-2">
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
        </div>

        {showDetails && <ProductCardActions product={product} />}
      </div>
    </div>
  );
}
