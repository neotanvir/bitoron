import { allProducts } from "@/data/products";
import type { Product } from "@/lib/types";

/**
 * Homepage product-rail selections. Each is derived deterministically from the
 * shared catalog (`allProducts`) — no new data source, no duplicated product
 * logic. The sort/slice criteria mirror how a real backend would query each
 * rail (e.g. ORDER BY sold_count DESC), so swapping these for API calls later
 * only changes the fetch, not the components.
 */

const RAIL_SIZE = 10;

/** Trending: highest sold count. */
export function trendingRailProducts(): Product[] {
  return [...allProducts].sort((a, b) => b.soldCount - a.soldCount).slice(0, RAIL_SIZE);
}

/** New arrivals: lowest sold count (proxy for "recently added" without a date). */
export function newArrivalRailProducts(): Product[] {
  return [...allProducts].sort((a, b) => a.soldCount - b.soldCount).slice(0, RAIL_SIZE);
}

/** Featured: highest rating. */
export function featuredRailProducts(): Product[] {
  return [...allProducts].sort((a, b) => b.rating - a.rating).slice(0, RAIL_SIZE);
}

/** Best selling: highest (price × soldCount) revenue proxy. */
export function bestSellingRailProducts(): Product[] {
  return [...allProducts]
    .sort((a, b) => b.price * b.soldCount - a.price * a.soldCount)
    .slice(0, RAIL_SIZE);
}
