"use client";

import { Heart } from "lucide-react";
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
            <ProductCard
              product={product}
              showDetails
              className="h-full"
              onRemove={() => remove(product.id)}
              removeLabel={`Remove ${product.name} from wishlist`}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
