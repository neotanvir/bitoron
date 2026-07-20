"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import ProductFilters from "@/components/products/ProductFilters";
import ProductsToolbar from "@/components/products/ProductsToolbar";
import ProductGrid from "@/components/products/ProductGrid";
import Pagination from "@/components/products/Pagination";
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

function toggleInSet(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) {
    next.delete(id);
  } else {
    next.add(id);
  }
  return next;
}

export default function ProductsExplorer({ products }: ProductsExplorerProps) {
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(new Set());
  const [selectedBrands, setSelectedBrands] = useState<Set<string>>(new Set());
  const [selectedAvailability, setSelectedAvailability] = useState<Set<string>>(new Set());
  const [selectedPriceRange, setSelectedPriceRange] = useState<string | null>(null);
  const [minRating, setMinRating] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState(sortOptions[0].id);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    if (!filtersOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setFiltersOpen(false);
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [filtersOpen]);

  function resetFilters() {
    setSelectedCategories(new Set());
    setSelectedBrands(new Set());
    setSelectedAvailability(new Set());
    setSelectedPriceRange(null);
    setMinRating(null);
  }

  const activePriceRange = priceRanges.find((range) => range.id === selectedPriceRange) ?? null;

  const filteredProducts = useMemo(() => {
    const filtered = products.filter((product) => {
      if (selectedCategories.size > 0 && !selectedCategories.has(product.categorySlug)) {
        return false;
      }
      if (selectedBrands.size > 0 && !selectedBrands.has(product.brand)) {
        return false;
      }
      if (selectedAvailability.size > 0) {
        const status = product.inStock ? "in-stock" : "out-of-stock";
        if (!selectedAvailability.has(status)) return false;
      }
      if (activePriceRange) {
        if (product.price < activePriceRange.min) return false;
        if (activePriceRange.max !== null && product.price >= activePriceRange.max) return false;
      }
      if (minRating !== null && product.rating < minRating) {
        return false;
      }
      return true;
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case "price-asc":
        sorted.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        sorted.sort((a, b) => b.price - a.price);
        break;
      case "rating":
        sorted.sort((a, b) => b.rating - a.rating);
        break;
      case "newest":
        sorted.reverse();
        break;
      default:
        sorted.sort((a, b) => b.soldCount - a.soldCount);
    }
    return sorted;
  }, [
    products,
    selectedCategories,
    selectedBrands,
    selectedAvailability,
    activePriceRange,
    minRating,
    sortBy,
  ]);

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <div
        className={`fixed inset-0 z-40 lg:static lg:z-auto ${filtersOpen ? "" : "hidden lg:block"}`}
      >
        {filtersOpen && (
          <div
            className="fixed inset-0 bg-black/40 lg:hidden"
            onClick={() => setFiltersOpen(false)}
            aria-hidden="true"
          />
        )}
        <div
          role={filtersOpen ? "dialog" : undefined}
          aria-modal={filtersOpen ? true : undefined}
          aria-label="Product filters"
          className="relative z-10 h-full w-[85%] max-w-xs overflow-y-auto bg-white p-4 shadow-2xl lg:static lg:h-auto lg:w-full lg:max-w-none lg:overflow-visible lg:bg-transparent lg:p-0 lg:shadow-none"
        >
          {filtersOpen && (
            <div className="mb-3 flex items-center justify-between lg:hidden">
              <h2 className="text-base font-bold text-ink-900">Filters</h2>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
                className="flex size-9 items-center justify-center rounded-full text-ink-500 hover:bg-gray-50"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          )}
          <ProductFilters
            categories={categoryOptions}
            brands={brandOptions}
            priceRanges={priceRanges}
            availability={availabilityOptions}
            ratingThresholds={ratingThresholds}
            selectedCategories={selectedCategories}
            selectedBrands={selectedBrands}
            selectedAvailability={selectedAvailability}
            selectedPriceRange={selectedPriceRange}
            minRating={minRating}
            onToggleCategory={(id) => setSelectedCategories((prev) => toggleInSet(prev, id))}
            onToggleBrand={(id) => setSelectedBrands((prev) => toggleInSet(prev, id))}
            onToggleAvailability={(id) =>
              setSelectedAvailability((prev) => toggleInSet(prev, id))
            }
            onSelectPriceRange={setSelectedPriceRange}
            onSelectRating={setMinRating}
            onReset={resetFilters}
          />
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <ProductsToolbar
          resultCount={filteredProducts.length}
          sortOptions={sortOptions}
          sortBy={sortBy}
          onSortChange={setSortBy}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onOpenFilters={() => setFiltersOpen(true)}
        />

        <ProductGrid products={filteredProducts} viewMode={viewMode} onResetFilters={resetFilters} />

        {filteredProducts.length > 0 && <Pagination />}
      </div>
    </div>
  );
}
