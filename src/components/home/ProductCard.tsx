import Link from "next/link";
import { Trash2 } from "lucide-react";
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
  /** Shows interactive wishlist button. Off by default on homepage for pure RSC rendering. */
  showWishlist?: boolean;
  /** Preloads image artwork for above-the-fold cards. */
  priority?: boolean;
  /** Shows a loading state shimmer overlay on the card. */
  loading?: boolean;
  /** Renders a remove-from-wishlist corner button on the image instead of the wishlist heart. */
  onRemove?: () => void;
  /** Accessible label for the remove button; defaults to a generic wishlist-removal phrase. */
  removeLabel?: string;
}

/** Cards always link via the product's slug — never its id — for a stable, SEO-friendly URL. */
export function productDetailHref(product: Pick<Product, "slug">): string {
  return `/products/${product.slug}`;
}

/** Stock badge tone + label from on-hand units (premium card micro-info). */
function stockBadge(product: Product): { label: string; className: string } | null {
  if (!product.inStock) return { label: "Out of Stock", className: "bg-ink-900/85 text-white" };
  if (product.stock <= 10) return { label: "Low Stock", className: "bg-accent-500/90 text-white" };
  return null; // "In stock" is the default — no badge needed to avoid clutter.
}

export default function ProductCard({
  product,
  className = "",
  layout = "grid",
  showDetails = false,
  showWishlist = false,
  priority = false,
  loading = false,
  onRemove,
  removeLabel,
}: ProductCardProps) {
  const isList = layout === "list";
  const href = productDetailHref(product);
  const stock = stockBadge(product);

  return (
    <div
      className={`group relative flex h-full overflow-hidden rounded-2xl border border-gray-100 bg-white interactive-card ${
        loading ? "loading" : ""
      } ${isList ? "flex-row" : "flex-col"} ${className}`}
      aria-busy={loading}
    >
      {/* Stretched link: covers the whole card so any non-interactive area
          navigates to the product. Interactive children below use
          `pointer-events-none`/`pointer-events-auto` to sit above it. */}
      {!loading && (
        <Link
          href={href}
          aria-label={`View ${product.name}`}
          className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        />
      )}

      <div className={`pointer-events-none relative z-10 shrink-0 ${isList ? "w-32 sm:w-48" : "w-full"}`}>
        <ProductImage
          src={product.images[0]}
          alt={product.name}
          priority={priority}
          className={`h-full w-full ${isList ? "" : "aspect-square"}`}
          imageClassName="pointer-events-none transition-transform duration-500 ease-out group-hover:scale-105"
        />

        {/* Discount badge */}
        {product.discountPercent > 0 && (
          <span className="card-badge-in pointer-events-none absolute left-3 top-3 rounded-full bg-accent-500 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
            -{product.discountPercent}%
          </span>
        )}

        {/* Stock badge (only when not the default "in stock") */}
        {stock && (
          <span
            className={`card-badge-in pointer-events-none absolute left-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold shadow-sm ${stock.className} ${product.discountPercent > 0 ? "mt-7" : ""}`}
          >
            {stock.label}
          </span>
        )}

        {/* Rendered as a direct child of the image wrapper (not an extra div)
            so its own `absolute right-3 top-3` anchors to the image's
            corner. A wrapping div here has no flow height (its only child is
            absolutely positioned), so it collapses to zero-height right
            after the image and the button ends up positioned below the
            image instead of over it — invisibly overlapped and click-stolen
            by the content block underneath. */}
        {showWishlist && <WishlistButton productName={product.name} product={product} />}

        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel ?? `Remove ${product.name} from wishlist`}
            className="pointer-events-auto absolute right-3 top-3 z-10 flex size-8 items-center justify-center rounded-full bg-white/90 text-ink-500 shadow-sm backdrop-blur transition-all hover:scale-110 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="relative z-10 flex flex-1 flex-col gap-2 p-4">
        {showDetails && (
          <p className="pointer-events-none text-[11px] font-semibold uppercase tracking-wide text-ink-400">
            {product.brand}
          </p>
        )}

        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-900 min-h-[2.5rem]">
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
