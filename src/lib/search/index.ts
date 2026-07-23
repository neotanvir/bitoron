/**
 * Public surface of the search feature. Import from `@/lib/search` only —
 * consumers should never reach past this barrel into the engine internals or
 * the catalog.
 */
export {
  searchProducts,
  type SearchResult,
  type SearchOptions,
  type SearchMatchField,
} from "./engine";
export {
  type SearchProvider,
  MockCatalogProvider,
  searchProvider,
} from "./provider";
export {
  normalizeText,
  tokenize,
  getHighlightSegments,
  type HighlightSegment,
} from "./scoring";
export {
  getRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
} from "./recentSearches";
