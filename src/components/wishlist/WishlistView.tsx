"use client";

import { Heart, Trash2 } from "lucide-react";
import ProductCard from "@/components/home/ProductCard";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import { useWishlist } from "@/components/wishlist/WishlistProvider";

/**
 * Renders the saved wishlist items from the shared wishlist store. Empty state
 * until the store hydrates or the wishlist has items. Each card links to the
 * product detail page (via the shared `ProductCard`); a remove control sits on
 * each card.
 */
export default function WishlistView() {
  const { entries, hydrated, remove } = useWishlist();

  if (hydrated && entries.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="Your wishlist is empty"
        description="Tap the heart on any product to save it here for later."
        action={<Button href="/products">Browse Products</Button>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-500">
          {entries.length} {entries.length === 1 ? "item" : "items"} saved
        </p>
      </div>

      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {entries.map(({ product }) => (
          <li key={product.id} className="group relative">
            <ProductCard product={product} showDetails className="h-full" />
            <button
              type="button"
              onClick={() => remove(product.id)}
              aria-label={`Remove ${product.name} from wishlist`}
              className="pointer-events-auto absolute bottom-4 right-4 z-20 flex size-9 items-center justify-center rounded-full border border-gray-200 bg-white text-ink-500 shadow-sm transition hover:border-accent-500 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
