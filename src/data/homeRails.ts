import { storefrontProductService } from "@/lib/services/storefrontProductService";
import type { Product } from "@/lib/types";

export interface HomepageRailsData {
  trending: Product[];
  newArrivals: Product[];
  featured: Product[];
  bestSelling: Product[];
}

/**
 * Returns all four homepage rails.
 *
 * Trending, Featured and Best Selling come from the admin-curated
 * HomepageProductPlacement rows; New Arrival is derived automatically from
 * Product.createdAt. The previous sold-count/rating heuristics are gone — see
 * getHomepageRails for why.
 */
export async function getHomepageRailsData(
  viewerIsReseller = false,
  limits?: Partial<Record<"trending" | "newArrivals" | "featured" | "bestSelling", number>>,
): Promise<HomepageRailsData> {
  return storefrontProductService.getHomepageRails(viewerIsReseller, limits);
}
