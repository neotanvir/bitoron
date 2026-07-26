"use client";

import { useEffect } from "react";
import { useRecentlyViewed } from "@/lib/hooks/useRecentlyViewed";
import RecentlyViewedProducts from "@/components/product-details/RecentlyViewedProducts";
import type { Product } from "@/lib/types";

interface ProductViewTrackerProps {
  product: Product;
}

export default function ProductViewTracker({ product }: ProductViewTrackerProps) {
  const { items, addRecentlyViewed } = useRecentlyViewed();

  useEffect(() => {
    addRecentlyViewed(product);
  }, [product, addRecentlyViewed]);

  return <RecentlyViewedProducts products={items} currentProductId={product.id} />;
}
