import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PUBLIC_CATALOG_TAG, PUBLIC_CATALOG_TTL_SECONDS } from "./publicCatalogCache";

/**
 * Regression tests for public catalog caching (C6).
 *
 * The cache is shared across ALL visitors, so the boundary is a correctness
 * and a security property, not a tuning knob. These guards pin it:
 *
 *   - getAllProducts must NEVER be cached. It carries live stock (derived from
 *     Inventory, which changes on every order/reservation) and per-viewer
 *     reseller pricing. A shared cache entry would leak wholesale money fields
 *     across channels and show wrong availability.
 *   - Only viewer-independent, money-free, stock-free, admin-curated structure
 *     is cached.
 *   - Every admin write that changes that structure revalidates the tag,
 *     because revalidatePath does NOT clear unstable_cache entries.
 */
export function runPublicCatalogCacheTests() {
  console.log("=== PUBLIC CATALOG CACHE (C6) TESTS ===");

  const read = (relative: string) => readFileSync(resolve(process.cwd(), relative), "utf8");

  // 1. The cache is tagged and bounded.
  {
    assert.strictEqual(typeof PUBLIC_CATALOG_TAG, "string");
    assert.ok(PUBLIC_CATALOG_TAG.length > 0, "tag must be non-empty");
    assert.ok(
      Number.isFinite(PUBLIC_CATALOG_TTL_SECONDS) && PUBLIC_CATALOG_TTL_SECONDS > 0,
      "a bounded TTL must back the tag so no entry can be stale forever",
    );
    assert.ok(
      PUBLIC_CATALOG_TTL_SECONDS <= 3600,
      "TTL must stay short enough that a missed invalidation self-heals within the hour",
    );
    console.log(`  ✅ PASS: 1. tagged cache with a bounded ${PUBLIC_CATALOG_TTL_SECONDS}s TTL safety net`);
  }

  // 2. THE critical guard: the product catalog query is never cached.
  {
    const service = read("src/lib/services/storefrontProductService.ts");

    assert.ok(
      !/cachePublicCatalogRead/.test(service) && !/unstable_cache/.test(service),
      "storefrontProductService must NOT cache product reads — getAllProducts carries " +
        "live stock and per-viewer reseller pricing (profit/resellerCost/minSellingPrice). " +
        "A shared cache entry would leak wholesale pricing across channels and serve " +
        "stale availability.",
    );

    // The per-viewer pricing projection must still be applied at read time.
    assert.ok(
      /includeResellerPricing \? profit : 0/.test(service),
      "reseller pricing projection must remain per-viewer",
    );
    console.log("  ✅ PASS: 2. getAllProducts stays uncached (live stock + per-viewer pricing)");
  }

  // 3. Only viewer-independent, money-free, stock-free reads are cached.
  {
    const cachedModules = [
      "src/lib/services/homepagePlacementQueries.ts",
      "src/lib/homepage/featuredCategoriesSettings.ts",
    ];

    for (const relative of cachedModules) {
      const source = read(relative);
      assert.ok(/cachePublicCatalogRead\(/.test(source), `${relative} should use the shared wrapper`);

      // Nothing cached here may select money or stock columns.
      for (const forbidden of [
        "resellerPrice",
        "minSellingPrice",
        "compareAtPrice",
        "inventory",
        "viewerIsReseller",
      ]) {
        assert.ok(
          !new RegExp(`\\b${forbidden}\\b`).test(source),
          `${relative} must not cache ${forbidden} — cached entries are shared across all viewers`,
        );
      }
    }
    console.log("  ✅ PASS: 3. cached reads carry no pricing, no stock, no viewer identity");
  }

  // 4. A stale placement id can never surface a product that must not render:
  //    ids are mapped through the LIVE catalog result and unknown ids dropped.
  {
    const service = read("src/lib/services/storefrontProductService.ts");
    const rails = service.slice(service.indexOf("async getHomepageRails"));
    assert.ok(
      /byId\.get\(id\)/.test(rails) && /\.filter\(/.test(rails),
      "getHomepageRails must map cached ids through the live catalog and drop unknown ids, " +
        "so a stale id for an unpublished/deleted product cannot render",
    );
    console.log("  ✅ PASS: 4. stale ids are filtered against the live catalog, never rendered");
  }

  // 5. Every admin write that changes cached structure revalidates the tag.
  //    revalidatePath alone does NOT clear unstable_cache entries.
  {
    const actions = read("src/app/actions/admin/catalogActions.ts");
    assert.ok(/import \{ PUBLIC_CATALOG_TAG \}/.test(actions), "actions must import the tag");

    const tagCalls = (actions.match(/revalidateTag\(PUBLIC_CATALOG_TAG\)/g) ?? []).length;
    assert.ok(
      tagCalls >= 6,
      `expected the product create/update/delete and category create/update/delete paths to ` +
        `revalidate the tag; found ${tagCalls}`,
    );

    // Each storefront-facing revalidatePath("/") must be accompanied by a tag
    // revalidation, otherwise a rail edit would sit stale until the TTL.
    const homeRevalidations = (actions.match(/revalidatePath\("\/"\)/g) ?? []).length;
    assert.ok(
      tagCalls >= homeRevalidations,
      "every homepage revalidation must also revalidate the catalog tag",
    );
    console.log(`  ✅ PASS: 5. ${tagCalls} admin write paths revalidate the catalog tag`);
  }

  // 6. Personalised / transactional data is never routed through this cache.
  {
    const forbiddenModules = [
      "src/lib/services/storefrontProductService.ts",
      "src/app/actions/storefront/checkoutActions.ts",
      "src/lib/auth/serverAuth.ts",
    ];
    for (const relative of forbiddenModules) {
      const source = read(relative);
      assert.ok(
        !/cachePublicCatalogRead/.test(source),
        `${relative} must not use the shared public cache — it handles per-user, ` +
          "transactional or authentication data",
      );
    }
    console.log("  ✅ PASS: 6. cart/checkout/auth/product reads stay outside the shared cache");
  }

  console.log("✅ ALL PUBLIC CATALOG CACHE TESTS PASSED!\n");
}

if (require.main === module) {
  runPublicCatalogCacheTests();
}
