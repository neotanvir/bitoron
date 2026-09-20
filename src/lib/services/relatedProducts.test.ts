import assert from "node:assert";
import {
  RELATED_PRODUCTS_LIMIT,
  composeRelatedProducts,
  getRelatedProducts,
} from "@/lib/productDetail";
import type { Product } from "@/lib/types";

/**
 * Regression tests for the related-products rail (C1).
 *
 * The detail page used to load the ENTIRE catalog and filter it down to four
 * cards. It now asks the storefront service for a scoped result built from at
 * most two `take`-limited queries. These tests pin the ranking so that change
 * cannot alter which products appear, or in what order.
 *
 * `simulateScopedQueryPlan` mirrors, in memory, exactly what the two Prisma
 * queries do (same publication/channel filter, same newest-first order, same
 * `take`). The equivalence assertions below then prove the scoped plan and the
 * old full-pool helper agree for every shape of catalog. This validates the
 * query PLAN, not the generated SQL — the SQL itself is exercised by loading a
 * real product detail page.
 */

let seq = 0;

/**
 * Builds a product. `createdRank` mimics catalog position: the pool is always
 * handed to the helpers newest-first, so a lower rank means newer.
 */
function makeProduct(id: string, categorySlug: string): Product {
  seq += 1;
  return {
    id,
    slug: id,
    name: `Product ${id}`,
    brand: "Bitoron",
    categorySlug,
    sku: `SKU-${seq}`,
    price: 100,
    originalPrice: 120,
    discountPercent: 17,
    profit: 0,
    resellerCost: 0,
    minSellingPrice: 0,
    rating: 4,
    reviewCount: 2,
    soldCount: 23,
    inStock: true,
    stock: 5,
    images: [`/products/${id}-1.svg`],
    tone: "sky",
  } as Product;
}

/**
 * In-memory mirror of the service's two scoped queries.
 *
 * Query 1: same category, current excluded, newest first, take `limit`.
 * Query 2: only when query 1 came up short — other categories, current
 *          excluded, newest first, take the remainder.
 *
 * `pool` must already be newest-first, which is what the shared
 * STOREFRONT_PRODUCT_ORDER (`createdAt desc`) guarantees.
 */
function simulateScopedQueryPlan(
  pool: Product[],
  current: Pick<Product, "id" | "categorySlug">,
  limit: number = RELATED_PRODUCTS_LIMIT,
): { sameCategory: Product[]; otherCategories: Product[]; queryCount: number } {
  const sameCategory = pool
    .filter((p) => p.id !== current.id && p.categorySlug === current.categorySlug)
    .slice(0, limit);

  const remaining = limit - sameCategory.length;
  if (remaining <= 0) {
    return { sameCategory, otherCategories: [], queryCount: 1 };
  }

  const otherCategories = pool
    .filter((p) => p.id !== current.id && p.categorySlug !== current.categorySlug)
    .slice(0, remaining);

  return { sameCategory, otherCategories, queryCount: 2 };
}

function runScopedPlan(
  pool: Product[],
  current: Pick<Product, "id" | "categorySlug">,
  limit: number = RELATED_PRODUCTS_LIMIT,
): Product[] {
  const plan = simulateScopedQueryPlan(pool, current, limit);
  return composeRelatedProducts(plan.sameCategory, plan.otherCategories, limit);
}

const ids = (products: Product[]) => products.map((p) => p.id);

export function runRelatedProductsTests() {
  console.log("=== RELATED PRODUCTS SCOPED QUERY TESTS ===");

  // 1. Same category fills the rail entirely; current product excluded.
  {
    const current = makeProduct("cur", "electronics");
    const pool = [
      current,
      makeProduct("e1", "electronics"),
      makeProduct("e2", "electronics"),
      makeProduct("e3", "electronics"),
      makeProduct("e4", "electronics"),
      makeProduct("e5", "electronics"),
      makeProduct("b1", "beauty"),
    ];

    const scoped = runScopedPlan(pool, current);
    assert.deepStrictEqual(ids(scoped), ["e1", "e2", "e3", "e4"], "newest four same-category");
    assert.ok(!ids(scoped).includes("cur"), "current product never appears");
    assert.deepStrictEqual(ids(scoped), ids(getRelatedProducts(pool, current)), "matches full-pool ranking");

    // The second query must not run when the category alone fills the rail.
    assert.strictEqual(simulateScopedQueryPlan(pool, current).queryCount, 1, "only one query needed");
    console.log("  ✅ PASS: 1. same-category fill, current excluded, single query");
  }

  // 2. Short category is topped up from other categories, in catalog order.
  {
    const current = makeProduct("cur", "electronics");
    const pool = [
      current,
      makeProduct("e1", "electronics"),
      makeProduct("b1", "beauty"),
      makeProduct("b2", "beauty"),
      makeProduct("h1", "home"),
      makeProduct("h2", "home"),
    ];

    const scoped = runScopedPlan(pool, current);
    assert.deepStrictEqual(ids(scoped), ["e1", "b1", "b2", "h1"], "same-category first, then fillers");
    assert.deepStrictEqual(ids(scoped), ids(getRelatedProducts(pool, current)), "matches full-pool ranking");
    assert.strictEqual(simulateScopedQueryPlan(pool, current).queryCount, 2, "filler query runs");
    console.log("  ✅ PASS: 2. padding from other categories preserves order");
  }

  // 3. Sparse catalogs: fewer products than the limit, and no siblings at all.
  {
    const current = makeProduct("cur", "electronics");
    const tiny = [current, makeProduct("b1", "beauty")];
    assert.deepStrictEqual(ids(runScopedPlan(tiny, current)), ["b1"], "returns what exists");
    assert.deepStrictEqual(
      ids(runScopedPlan(tiny, current)),
      ids(getRelatedProducts(tiny, current)),
      "matches full-pool ranking",
    );

    const alone = [current];
    assert.deepStrictEqual(runScopedPlan(alone, current), [], "only product in catalog -> empty rail");
    assert.deepStrictEqual(runScopedPlan([], current), [], "empty catalog -> empty rail");
    console.log("  ✅ PASS: 3. sparse/empty catalogs degrade to a shorter rail, never an error");
  }

  // 4. Exhaustive equivalence: the scoped plan and the full-pool helper agree
  //    for every catalog shape, so the query change cannot alter the rail.
  {
    const categories = ["electronics", "beauty", "home"];
    let checked = 0;

    for (let sameCount = 0; sameCount <= 6; sameCount++) {
      for (let otherCount = 0; otherCount <= 6; otherCount++) {
        const current = makeProduct("cur", "electronics");
        const pool: Product[] = [current];
        for (let i = 0; i < sameCount; i++) pool.push(makeProduct(`same${i}`, "electronics"));
        for (let i = 0; i < otherCount; i++) {
          pool.push(makeProduct(`other${i}`, categories[1 + (i % 2)]));
        }

        for (const limit of [1, 2, 4, 8]) {
          assert.deepStrictEqual(
            ids(runScopedPlan(pool, current, limit)),
            ids(getRelatedProducts(pool, current, limit)),
            `same=${sameCount} other=${otherCount} limit=${limit}`,
          );
          checked++;
        }
      }
    }

    assert.ok(checked === 196, `expected 196 combinations, checked ${checked}`);
    console.log(`  ✅ PASS: 4. scoped plan == full-pool ranking across ${checked} catalog shapes`);
  }

  // 5. The rail never exceeds its limit, and never repeats a product.
  {
    const current = makeProduct("cur", "electronics");
    const pool = [current];
    for (let i = 0; i < 20; i++) pool.push(makeProduct(`e${i}`, "electronics"));
    for (let i = 0; i < 20; i++) pool.push(makeProduct(`b${i}`, "beauty"));

    for (const limit of [1, 3, RELATED_PRODUCTS_LIMIT, 10]) {
      const out = runScopedPlan(pool, current, limit);
      assert.strictEqual(out.length, limit, `respects limit ${limit}`);
      assert.strictEqual(new Set(ids(out)).size, out.length, "no duplicates");
      assert.ok(!ids(out).includes("cur"), "current excluded");
    }

    assert.deepStrictEqual(runScopedPlan(pool, current, 0), [], "limit 0 -> empty rail");
    console.log("  ✅ PASS: 5. limit respected, no duplicates, current always excluded");
  }

  // 6. The default limit stays 4 — the rail is a 4-column grid.
  {
    assert.strictEqual(RELATED_PRODUCTS_LIMIT, 4, "default related-products limit is 4");
    console.log("  ✅ PASS: 6. default rail size unchanged (4)");
  }

  console.log("✅ ALL RELATED PRODUCTS TESTS PASSED!\n");
}

if (require.main === module) {
  runRelatedProductsTests();
}
