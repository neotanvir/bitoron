import { storefrontProductService } from "@/lib/services/storefrontProductService";
import type { Product } from "@/lib/types";

const RAIL_SIZE = 10;

/** Trending: highest sold count. */
export async function trendingRailProducts(): Promise<Product[]> {
  const products = await storefrontProductService.getAllProducts();
  return [...products].sort((a, b) => b.soldCount - a.soldCount).slice(0, RAIL_SIZE);
}

/** New arrivals: lowest sold count or newest created. */
export async function newArrivalRailProducts(): Promise<Product[]> {
  const products = await storefrontProductService.getAllProducts();
  return [...products].sort((a, b) => a.soldCount - b.soldCount).slice(0, RAIL_SIZE);
}

/** Featured: highest rating. */
export async function featuredRailProducts(): Promise<Product[]> {
  const products = await storefrontProductService.getAllProducts();
  return [...products].sort((a, b) => b.rating - a.rating).slice(0, RAIL_SIZE);
}

/** Best selling: highest revenue. */
export async function bestSellingRailProducts(): Promise<Product[]> {
  const products = await storefrontProductService.getAllProducts();
  return [...products]
    .sort((a, b) => b.price * b.soldCount - a.price * a.soldCount)
    .slice(0, RAIL_SIZE);
}
