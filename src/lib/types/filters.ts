export interface FilterOption {
  id: string;
  label: string;
  count: number;
}

export interface PriceRangeOption {
  id: string;
  label: string;
  min: number;
  max: number | null;
}

export interface SortOption {
  id: string;
  label: string;
}

/**
 * Flat, serializable state for the Product Listing page's filters/sort/view.
 * Kept as plain strings/arrays (not Sets) so it maps directly to/from
 * URLSearchParams — see `src/lib/productFilterParams.ts`.
 */
export interface ProductListFilterState {
  /** Free-text search query (the `q` URL param). Empty string when browsing. */
  query: string;
  categories: string[];
  brands: string[];
  availability: string[];
  priceRange: string | null;
  minRating: number | null;
  sort: string;
  view: "grid" | "list";
}
