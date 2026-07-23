import type { ProductListFilterState } from "@/lib/types";

const PARAM_KEYS = {
  query: "q",
  categories: "category",
  brands: "brand",
  availability: "availability",
  priceRange: "price",
  minRating: "rating",
  sort: "sort",
  view: "view",
} as const;

/**
 * Serializes/parses ProductListFilterState to and from URLSearchParams.
 * Not wired into the product listing page yet — this is the conversion
 * layer it can adopt (via useSearchParams/router) to make filters
 * shareable/bookmarkable, without changing how ProductsExplorer manages
 * state today.
 */
export function filterStateToSearchParams(state: ProductListFilterState): URLSearchParams {
  const params = new URLSearchParams();

  if (state.query.trim()) {
    params.set(PARAM_KEYS.query, state.query.trim());
  }
  if (state.categories.length > 0) {
    params.set(PARAM_KEYS.categories, state.categories.join(","));
  }
  if (state.brands.length > 0) {
    params.set(PARAM_KEYS.brands, state.brands.join(","));
  }
  if (state.availability.length > 0) {
    params.set(PARAM_KEYS.availability, state.availability.join(","));
  }
  if (state.priceRange) {
    params.set(PARAM_KEYS.priceRange, state.priceRange);
  }
  if (state.minRating !== null) {
    params.set(PARAM_KEYS.minRating, String(state.minRating));
  }
  if (state.sort) {
    params.set(PARAM_KEYS.sort, state.sort);
  }
  if (state.view !== "grid") {
    params.set(PARAM_KEYS.view, state.view);
  }

  return params;
}

export function searchParamsToFilterState(
  params: URLSearchParams,
  defaults: ProductListFilterState,
): ProductListFilterState {
  const query = params.get(PARAM_KEYS.query);
  const categories = params.get(PARAM_KEYS.categories);
  const brands = params.get(PARAM_KEYS.brands);
  const availability = params.get(PARAM_KEYS.availability);
  const priceRange = params.get(PARAM_KEYS.priceRange);
  const minRating = params.get(PARAM_KEYS.minRating);
  const sort = params.get(PARAM_KEYS.sort);
  const view = params.get(PARAM_KEYS.view);

  return {
    query: query ?? defaults.query,
    categories: categories ? categories.split(",").filter(Boolean) : defaults.categories,
    brands: brands ? brands.split(",").filter(Boolean) : defaults.brands,
    availability: availability
      ? availability.split(",").filter(Boolean)
      : defaults.availability,
    priceRange: priceRange ?? defaults.priceRange,
    minRating: minRating !== null ? Number(minRating) : defaults.minRating,
    sort: sort ?? defaults.sort,
    view: view === "list" ? "list" : defaults.view,
  };
}
