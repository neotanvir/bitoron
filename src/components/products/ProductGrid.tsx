import { PackageSearch } from "lucide-react";
import ProductCard from "@/components/home/ProductCard";
import EmptyState from "@/components/ui/EmptyState";
import type { Product } from "@/lib/types";

interface ProductGridProps {
  products: Product[];
  viewMode: "grid" | "list";
  onResetFilters?: () => void;
}

export default function ProductGrid({ products, viewMode, onResetFilters }: ProductGridProps) {
  if (products.length === 0) {
    return (
      <EmptyState
        icon={PackageSearch}
        title="No products match your filters"
        description="Try removing a few filters or adjusting your price range to see more results."
        action={
          onResetFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-full bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
            >
              Clear all filters
            </button>
          ) : undefined
        }
      />
    );
  }

  if (viewMode === "list") {
    return (
      <ul className="flex flex-col gap-4">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} layout="list" showDetails showWishlist className="h-full" />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 sm:gap-6">
      {products.map((product) => (
        <li key={product.id} className="h-full">
          <ProductCard product={product} showDetails showWishlist className="h-full" />
        </li>
      ))}
    </ul>
  );
}
