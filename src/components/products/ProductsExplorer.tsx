"use client";

import { useMemo, useState } from "react";
import ProductFilters from "@/components/products/ProductFilters";
import ProductsToolbar from "@/components/products/ProductsToolbar";
import ProductGrid from "@/components/products/ProductGrid";
import Pagination from "@/components/products/Pagination";
import MobileFilterDrawer from "@/components/products/MobileFilterDrawer";
import {
  createDefaultFilterState,
  filterProducts,
  sortProducts,
  toggleValue,
} from "@/lib/productFilters";
import {
  availabilityOptions,
  brandOptions,
  categoryOptions,
  priceRanges,
  ratingThresholds,
  sortOptions,
} from "@/data/products";
import type { Product } from "@/lib/types";

interface ProductsExplorerProps {
  products: Product[];
}

export default function ProductsExplorer({ products }: ProductsExplorerProps) {
  const [filters, setFilters] = useState(() => createDefaultFilterState(sortOptions[0].id));
  const [filtersOpen, setFiltersOpen] = useState(false);

  function resetFilters() {
    setFilters(createDefaultFilterState(sortOptions[0].id));
  }

  const filteredProducts = useMemo(() => {
    return sortProducts(filterProducts(products, filters, priceRanges), filters.sort);
  }, [products, filters]);

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <MobileFilterDrawer open={filtersOpen} onClose={() => setFiltersOpen(false)}>
        <ProductFilters
          categories={categoryOptions}
          brands={brandOptions}
          priceRanges={priceRanges}
          availability={availabilityOptions}
          ratingThresholds={ratingThresholds}
          filters={filters}
          onToggleCategory={(id) =>
            setFilters((prev) => ({ ...prev, categories: toggleValue(prev.categories, id) }))
          }
          onToggleBrand={(id) =>
            setFilters((prev) => ({ ...prev, brands: toggleValue(prev.brands, id) }))
          }
          onToggleAvailability={(id) =>
            setFilters((prev) => ({
              ...prev,
              availability: toggleValue(prev.availability, id),
            }))
          }
          onSelectPriceRange={(id) => setFilters((prev) => ({ ...prev, priceRange: id }))}
          onSelectRating={(rating) => setFilters((prev) => ({ ...prev, minRating: rating }))}
          onReset={resetFilters}
        />
      </MobileFilterDrawer>

      <div className="flex flex-col gap-5">
        <ProductsToolbar
          resultCount={filteredProducts.length}
          sortOptions={sortOptions}
          sortBy={filters.sort}
          onSortChange={(sort) => setFilters((prev) => ({ ...prev, sort }))}
          viewMode={filters.view}
          onViewModeChange={(view) => setFilters((prev) => ({ ...prev, view }))}
          onOpenFilters={() => setFiltersOpen(true)}
        />

        <ProductGrid
          products={filteredProducts}
          viewMode={filters.view}
          onResetFilters={resetFilters}
        />

        {filteredProducts.length > 0 && <Pagination />}
      </div>
    </div>
  );
}
