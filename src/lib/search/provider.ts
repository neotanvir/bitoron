/**
 * Search provider abstraction. The UI depends only on this interface — never
 * on the catalog directly — so the mock, in-memory implementation below can be
 * swapped for a Prisma / Meilisearch / Algolia / OpenSearch / AI-backed one
 * without touching a single component.
 *
 * The interface is async on purpose: the mock resolves synchronously today, but
 * every realistic backend is network-bound, and consumers already await it.
 */
import type { Product } from "@/lib/types";
import { allProducts, brandOptions, categoryOptions } from "@/data/products";
import { searchProducts, type SearchOptions, type SearchResult } from "./engine";

export interface SearchProvider {
  /** Ranked product matches for a query. */
  search(query: string, options?: SearchOptions): Promise<SearchResult[]>;
  /** Suggested terms to show before the user types (trending/popular). */
  getPopularSearches(limit?: number): Promise<string[]>;
}

/**
 * Reads the shared mock catalog and runs the pure engine over it. This is the
 * single place in the search feature that is aware of `@/data/products`.
 */
export class MockCatalogProvider implements SearchProvider {
  constructor(private readonly products: Product[] = allProducts) {}

  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    return searchProducts(this.products, query, options);
  }

  async getPopularSearches(limit = 6): Promise<string[]> {
    // Derive "popular" terms from the catalog itself: the best-represented
    // categories and brands, interleaved and de-duplicated.
    const categories = [...categoryOptions]
      .sort((a, b) => b.count - a.count)
      .map((option) => option.label);
    const brands = [...brandOptions]
      .sort((a, b) => b.count - a.count)
      .map((option) => option.label);

    const interleaved: string[] = [];
    for (let i = 0; i < Math.max(categories.length, brands.length); i++) {
      if (categories[i]) interleaved.push(categories[i]);
      if (brands[i]) interleaved.push(brands[i]);
    }

    return Array.from(new Set(interleaved)).slice(0, limit);
  }
}

/** Default provider used across the app. Swap this to change search backends. */
export const searchProvider: SearchProvider = new MockCatalogProvider();
