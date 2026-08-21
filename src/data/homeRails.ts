import { storefrontProductService } from "@/lib/services/storefrontProductService";
import type { Product } from "@/lib/types";

export interface HomepageRailsData {
  trending: Product[];
  newArrivals: Product[];
  featured: Product[];
  bestSelling: Product[];
}

/**
 * Fetches the catalog once and returns all four homepage rails, instead of
 * each rail independently re-querying the full catalog. Same sort/slice
 * logic as before (trending: sold count, new arrivals: sold count asc,
 * featured: rating, best selling: price × sold count), delegated to the
 * existing `getHomepageRails` service method.
 */
export async function getHomepageRailsData(viewerIsReseller = false): Promise<HomepageRailsData> {
  return storefrontProductService.getHomepageRails(viewerIsReseller);
}
