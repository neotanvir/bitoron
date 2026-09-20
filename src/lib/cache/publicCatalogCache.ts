import { unstable_cache } from "next/cache";

/**
 * Tagged cache for PUBLIC, ADMIN-CURATED catalog STRUCTURE (C6).
 *
 * What may go through here, and why it is safe:
 *
 *   - It is identical for every visitor. Nothing viewer-dependent, nothing
 *     personalised, and in particular nothing that differs between the
 *     customer and reseller channels. A cache shared across viewers must
 *     never hold anything a specific viewer is entitled to see.
 *   - It contains no money. Reseller wholesale fields (profit, resellerCost,
 *     minSellingPrice) are projected per viewer in mapPrismaToProduct and must
 *     never be cached in a shared entry.
 *   - It contains no live stock. `stock`/`inStock` derive from Inventory and
 *     change on every order, reservation and stock edit.
 *   - It only changes through deliberate admin writes, which revalidate the
 *     tag below.
 *
 * DELIBERATELY NOT CACHED — `getAllProducts`. It carries live stock and
 * per-viewer pricing, so caching it would need invalidation on every order,
 * reservation and inventory adjustment (checkout and order code paths), and a
 * stale entry would show wrong stock badges and wrong availability filtering.
 * Product rails therefore still hydrate every product through the LIVE
 * catalog query; only the small "which ids belong in this rail" and "which
 * categories are featured" lookups are cached.
 *
 * That split also makes a stale entry harmless: `getHomepageRails` maps cached
 * ids through the live catalog result and drops any it does not contain, so a
 * placement id for a product that has since been unpublished or deleted cannot
 * render. The cache can only ever omit something new, never surface something
 * that must not appear.
 */

/** Revalidated by admin catalog/category writes. */
export const PUBLIC_CATALOG_TAG = "public-catalog-structure";

/**
 * Safety net only — admin writes revalidate the tag immediately. This bounds
 * staleness for any write path that might exist outside those actions (a
 * direct database edit, a future importer), mirroring the bounded-TTL approach
 * already used for SystemSetting reads.
 */
export const PUBLIC_CATALOG_TTL_SECONDS = 300;

/**
 * Wraps a public catalog-structure read in the shared tagged cache.
 *
 * `keyParts` must uniquely identify the query; `unstable_cache` additionally
 * folds the call arguments into the key, so one wrapper safely serves several
 * argument combinations (e.g. per section, per limit).
 */
export function cachePublicCatalogRead<Args extends unknown[], Result>(
  keyParts: string[],
  loader: (...args: Args) => Promise<Result>,
): (...args: Args) => Promise<Result> {
  return unstable_cache(loader, keyParts, {
    tags: [PUBLIC_CATALOG_TAG],
    revalidate: PUBLIC_CATALOG_TTL_SECONDS,
  });
}
