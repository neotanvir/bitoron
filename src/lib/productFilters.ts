import type { PriceRangeOption, Product, ProductListFilterState } from "@/lib/types";

/**
 * Sort id used when a search query is active: results keep the relevance order
 * the search engine produced, so `sortProducts` leaves them untouched.
 */
export const RELEVANCE_SORT = "relevance";

export function createDefaultFilterState(defaultSort: string): ProductListFilterState {
  return {
    query: "",
    categories: [],
    brands: [],
    availability: [],
    priceRange: null,
    minRating: null,
    sort: defaultSort,
    view: "grid",
  };
}

export function toggleValue(values: string[], value: string): string[] {
  return values.includes(value)
    ? values.filter((existing) => existing !== value)
    : [...values, value];
}

export function filterProducts(
  products: Product[],
  state: ProductListFilterState,
  priceRanges: PriceRangeOption[],
): Product[] {
  const activePriceRange = state.priceRange
    ? (priceRanges.find((range) => range.id === state.priceRange) ?? null)
    : null;

  return products.filter((product) => {
    if (state.categories.length > 0 && !state.categories.includes(product.categorySlug)) {
      return false;
    }
    if (state.brands.length > 0 && !state.brands.includes(product.brand)) {
      return false;
    }
    if (state.availability.length > 0) {
      const status = product.inStock ? "in-stock" : "out-of-stock";
      if (!state.availability.includes(status)) return false;
    }
    if (activePriceRange) {
      if (product.price < activePriceRange.min) return false;
      if (activePriceRange.max !== null && product.price >= activePriceRange.max) return false;
    }
    if (state.minRating !== null && product.rating < state.minRating) {
      return false;
    }
    return true;
  });
}

export function sortProducts(products: Product[], sortBy: string): Product[] {
  // Relevance keeps the incoming order (already ranked by the search engine).
  if (sortBy === RELEVANCE_SORT) return products;

  const sorted = [...products];
  switch (sortBy) {
    case "price-asc":
      return sorted.sort((a, b) => a.price - b.price);
    case "price-desc":
      return sorted.sort((a, b) => b.price - a.price);
    case "rating":
      return sorted.sort((a, b) => b.rating - a.rating);
    case "newest":
      return sorted.reverse();
    default:
      return sorted.sort((a, b) => b.soldCount - a.soldCount);
  }
}
