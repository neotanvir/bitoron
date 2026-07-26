"use client";

import ProductCard from "@/components/home/ProductCard";
import type { Product } from "@/lib/types";

interface RecentlyViewedProductsProps {
  products: Product[];
  currentProductId: string;
}

export default function RecentlyViewedProducts({
  products,
  currentProductId,
}: RecentlyViewedProductsProps) {
  const filtered = products.filter((p) => p.id !== currentProductId);
  if (filtered.length === 0) return null;

  return (
    <section aria-labelledby="recently-viewed-heading" className="mt-12">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 id="recently-viewed-heading" className="text-xl font-bold text-ink-900 sm:text-2xl">
            Recently Viewed
          </h2>
          <p className="text-xs text-ink-500">Products you inspected recently</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {filtered.slice(0, 4).map((product) => (
          <ProductCard key={product.id} product={product} showDetails />
        ))}
      </div>
    </section>
  );
}
