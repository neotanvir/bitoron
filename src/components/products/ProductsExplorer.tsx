"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import ProductFilters from "@/components/products/ProductFilters";
import ProductsToolbar from "@/components/products/ProductsToolbar";
import ProductGrid from "@/components/products/ProductGrid";
import Pagination from "@/components/products/Pagination";
import MobileFilterDrawer from "@/components/products/MobileFilterDrawer";
import {
  RELEVANCE_SORT,
  createDefaultFilterState,
  filterProducts,
  sortProducts,
  toggleValue,
} from "@/lib/productFilters";
import {
  filterStateToSearchParams,
  searchParamsToFilterState,
} from "@/lib/productFilterParams";
import { searchProducts } from "@/lib/search";
import {
  availabilityOptions,
  brandOptions,
  categoryOptions,
  priceRanges,
  ratingThresholds,
  sortOptions,
} from "@/data/products";
import type { Product, ProductListFilterState, SortOption } from "@/lib/types";

interface ProductsExplorerProps {
  products: Product[];
}

const RELEVANCE_OPTION: SortOption = { id: RELEVANCE_SORT, label: "Relevance" };
const DEFAULT_SORT = sortOptions[0].id;
const PAGE_SIZE = 12;

/**
 * URL-driven product listing. The `q`/filter/sort/view search params are the
 * single source of truth: filter state is derived from the URL each render and
 * every interaction writes back to it (shareable, bookmarkable, back-button
 * friendly). Search keyword ranking is delegated to `@/lib/search`; facet
 * filtering and sorting reuse the existing `productFilters` pipeline.
 */
export default function ProductsExplorer({ products }: ProductsExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters = useMemo<ProductListFilterState>(() => {
    const params = new URLSearchParams(searchParams.toString());
    const hasQuery = (params.get("q") ?? "").trim().length > 0;
    const defaults = createDefaultFilterState(hasQuery ? RELEVANCE_SORT : DEFAULT_SORT);
    return searchParamsToFilterState(params, defaults);
  }, [searchParams]);

  const hasQuery = filters.query.trim().length > 0;

  const applyState = useCallback(
    (next: ProductListFilterState) => {
      const queryString = filterStateToSearchParams(next).toString();
      router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
        scroll: false,
      });
    },
    [router, pathname],
  );

  function resetFilters() {
    const cleared = createDefaultFilterState(hasQuery ? RELEVANCE_SORT : DEFAULT_SORT);
    applyState({ ...cleared, query: filters.query });
  }

  function clearSearch() {
    applyState({ ...filters, query: "", sort: DEFAULT_SORT });
  }

  const filteredProducts = useMemo(() => {
    const query = filters.query.trim();
    const base = query
      ? searchProducts(products, query).map((result) => result.product)
      : products;
    const faceted = filterProducts(base, filters, priceRanges);
    return sortProducts(faceted, filters.sort);
  }, [products, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const requestedPage = Math.max(1, Math.floor(Number(searchParams.get("page")) || 1));
  const currentPage = Math.min(requestedPage, totalPages);
  const pagedProducts = filteredProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const goToPage = useCallback(
    (next: number) => {
      const params = filterStateToSearchParams(filters);
      if (next > 1) params.set("page", String(next));
      const queryString = params.toString();
      router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
    },
    [filters, router, pathname],
  );

  const toolbarSortOptions = hasQuery ? [RELEVANCE_OPTION, ...sortOptions] : sortOptions;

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
            applyState({ ...filters, categories: toggleValue(filters.categories, id) })
          }
          onToggleBrand={(id) =>
            applyState({ ...filters, brands: toggleValue(filters.brands, id) })
          }
          onToggleAvailability={(id) =>
            applyState({
              ...filters,
              availability: toggleValue(filters.availability, id),
            })
          }
          onSelectPriceRange={(id) => applyState({ ...filters, priceRange: id })}
          onSelectRating={(rating) => applyState({ ...filters, minRating: rating })}
          onReset={resetFilters}
        />
      </MobileFilterDrawer>

      <div className="flex flex-col gap-5">
        {hasQuery && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm text-ink-600">
              Results for{" "}
              <span className="font-semibold text-ink-900">
                “{filters.query.trim()}”
              </span>
            </h2>
            <button
              type="button"
              onClick={clearSearch}
              className="flex items-center gap-1 rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-ink-600 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear search
            </button>
          </div>
        )}

        <ProductsToolbar
          resultCount={filteredProducts.length}
          sortOptions={toolbarSortOptions}
          sortBy={filters.sort}
          onSortChange={(sort) => applyState({ ...filters, sort })}
          viewMode={filters.view}
          onViewModeChange={(view) => applyState({ ...filters, view })}
          onOpenFilters={() => setFiltersOpen(true)}
        />

        <ProductGrid
          products={pagedProducts}
          viewMode={filters.view}
          onResetFilters={resetFilters}
        />

        <Pagination page={currentPage} totalPages={totalPages} onPageChange={goToPage} />
      </div>
    </div>
  );
}
