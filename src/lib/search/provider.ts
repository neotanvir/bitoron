/**
 * Database-backed search provider abstraction. Queries products from Prisma.
 */
import { storefrontProductService } from "@/lib/services/storefrontProductService";
import { searchProducts, type SearchOptions, type SearchResult } from "./engine";

export interface SearchProvider {
  /** Ranked product matches for a query. */
  search(query: string, options?: SearchOptions): Promise<SearchResult[]>;
  /** Suggested terms to show before the user types (trending/popular). */
  getPopularSearches(limit?: number): Promise<string[]>;
}

export class DatabaseCatalogProvider implements SearchProvider {
  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    const products = await storefrontProductService.getAllProducts();
    return searchProducts(products, query, options);
  }

  async getPopularSearches(limit = 6): Promise<string[]> {
    const categories = await storefrontProductService.getCategoryFilterOptions();
    const brands = await storefrontProductService.getBrandFilterOptions();

    const catLabels = categories.map((c) => c.label);
    const brandLabels = brands.map((b) => b.label);

    const interleaved: string[] = [];
    for (let i = 0; i < Math.max(catLabels.length, brandLabels.length); i++) {
      if (catLabels[i]) interleaved.push(catLabels[i]);
      if (brandLabels[i]) interleaved.push(brandLabels[i]);
    }

    return Array.from(new Set(interleaved)).slice(0, limit);
  }
}

export const MockCatalogProvider = DatabaseCatalogProvider;
export const searchProvider: SearchProvider = new DatabaseCatalogProvider();
