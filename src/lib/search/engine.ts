/**
 * Product search engine: turns a raw query + a set of products into scored,
 * ranked results. Pure and catalog-agnostic — the caller supplies the product
 * pool, so this same core backs both the in-memory mock provider and any
 * future data source (see `provider.ts`).
 */
import type { Product } from "@/lib/types";
import { scoreField, tokenize } from "./scoring";

export type SearchMatchField = "name" | "brand" | "category" | "sku";

export interface SearchResult {
  product: Product;
  /** Best field score in [0, 1]. */
  score: number;
  /** Field that produced the best score, for highlighting/labelling. */
  matchedField: SearchMatchField;
}

export interface SearchOptions {
  /** Max results to return. Omit for all matches. */
  limit?: number;
  /** Minimum score a product must reach to be included. Defaults to 0.3. */
  minScore?: number;
}

/**
 * Relative importance of each field. A name hit outranks a brand hit, which
 * outranks a category/sku hit, even at equal raw text similarity.
 */
const FIELD_WEIGHTS: Record<SearchMatchField, number> = {
  name: 1,
  brand: 0.75,
  category: 0.6,
  sku: 0.5,
};

const DEFAULT_MIN_SCORE = 0.3;

export function searchProducts(
  products: Product[],
  query: string,
  options: SearchOptions = {},
): SearchResult[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  const minScore = options.minScore ?? DEFAULT_MIN_SCORE;
  const results: SearchResult[] = [];

  for (const product of products) {
    const fields: Record<SearchMatchField, string> = {
      name: product.name,
      brand: product.brand,
      category: product.categorySlug,
      sku: product.sku,
    };

    let bestScore = 0;
    let bestField: SearchMatchField = "name";
    for (const field of Object.keys(fields) as SearchMatchField[]) {
      const score = scoreField(tokens, fields[field]) * FIELD_WEIGHTS[field];
      if (score > bestScore) {
        bestScore = score;
        bestField = field;
      }
    }

    if (bestScore >= minScore) {
      results.push({ product, score: bestScore, matchedField: bestField });
    }
  }

  // Rank by score, breaking ties with catalog popularity for a stable order.
  results.sort(
    (a, b) => b.score - a.score || b.product.soldCount - a.product.soldCount,
  );

  return options.limit ? results.slice(0, options.limit) : results;
}
