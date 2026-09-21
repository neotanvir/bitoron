// No `import "server-only"` guard here, deliberately. This module is reached
// through storefrontProductService, which sits in a module group Turbopack also
// resolves from client components, so the guard fails the build rather than
// catching a real mistake. The module is server-only by construction instead:
// it imports Prisma (which throws without DATABASE_URL) and every caller is a
// Server Component or server action. Matches how sectionConfigSettings and the
// other Prisma-backed settings modules in this codebase are written.
import { prisma } from "@/lib/prisma";
import { cachePublicCatalogRead } from "@/lib/cache/publicCatalogCache";
import {
  HOMEPAGE_SECTION_DEFAULT_PRODUCTS,
  HOMEPAGE_SECTION_MAX_PRODUCTS,
  orderPlacements,
  type ManualHomepageSection,
  type PlacementRow,
} from "@/lib/homepage/productPlacement";

/**
 * Database reads for homepage product rails.
 *
 * Separate from the pure rules in `productPlacement.ts` so those stay unit
 * testable; this module only fetches and delegates ordering.
 */

/**
 * Ordered product ids for one manually curated rail.
 *
 * Only ACTIVE, non-soft-deleted products are returned, so unpublishing or
 * deleting a product removes it from the homepage without the admin having to
 * remember to unpick it. Ordering and the cap come from `orderPlacements`.
 */
export const getPlacedProductIds = cachePublicCatalogRead(
  ["homepage-placed-product-ids"],
  async (
    section: ManualHomepageSection,
    limit: number = HOMEPAGE_SECTION_DEFAULT_PRODUCTS,
  ): Promise<string[]> => {
  const rows = await prisma.homepageProductPlacement.findMany({
    where: {
      section,
      // Publication state is filtered in the query, not after slicing, so a
      // hidden product never consumes one of the ten slots.
      product: { status: "ACTIVE", deletedAt: null },
    },
    select: { id: true, productId: true, section: true, priority: true, createdAt: true },
    // A generous DB-side bound; the authoritative cap is applied below.
    take: HOMEPAGE_SECTION_MAX_PRODUCTS * 5,
  });

  const placements: PlacementRow[] = rows.map((r) => ({
    id: r.id,
    productId: r.productId,
    section: r.section as ManualHomepageSection,
    priority: r.priority,
    createdAt: r.createdAt,
  }));

    return orderPlacements(placements, limit).map((p) => p.productId);
  },
);

/**
 * Newest ACTIVE products for the automatic New Arrival rail.
 *
 * Uses `createdAt` — the only date field every product is guaranteed to have
 * (`publishedAt` is nullable) — with `id` as a deterministic tiebreak for
 * products created in the same transaction. No membership rows exist for this
 * rail by design.
 */
export const getNewArrivalProductIds = cachePublicCatalogRead(
  ["homepage-new-arrival-ids"],
  async (limit: number = HOMEPAGE_SECTION_DEFAULT_PRODUCTS): Promise<string[]> => {
    const cap = Math.max(0, Math.min(HOMEPAGE_SECTION_MAX_PRODUCTS, Math.floor(limit)));
    if (cap === 0) return [];
    const rows = await prisma.product.findMany({
      where: { status: "ACTIVE", deletedAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: cap,
      select: { id: true },
    });
    return rows.map((r) => r.id);
  },
);

/** Current placements for one product, for pre-filling the product form. */
export async function getProductPlacements(
  productId: string,
): Promise<Record<ManualHomepageSection, { enabled: boolean; priority: number }>> {
  const rows = await prisma.homepageProductPlacement.findMany({
    where: { productId },
    select: { section: true, priority: true },
  });

  const result = {
    TRENDING: { enabled: false, priority: 1 },
    FEATURED: { enabled: false, priority: 1 },
    BEST_SELLING: { enabled: false, priority: 1 },
  } as Record<ManualHomepageSection, { enabled: boolean; priority: number }>;

  for (const row of rows) {
    result[row.section as ManualHomepageSection] = { enabled: true, priority: row.priority };
  }
  return result;
}
