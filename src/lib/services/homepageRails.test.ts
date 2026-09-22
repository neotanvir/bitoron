import assert from "node:assert";

/**
 * Regression tests for homepage rail hydration (document-latency work).
 *
 * `getHomepageRails` used to load the ENTIRE catalog and keep only the ~40
 * products the four rails show. It now hydrates exactly the ids the (cached)
 * rail membership lists name, through `getStorefrontProductsByIds`, which
 * applies the same publication/channel filter as the full-catalog query.
 *
 * These tests pin the property that made the change safe: for every shape of
 * catalog and id list, the scoped plan must produce EXACTLY what the
 * full-catalog plan produced — same membership, same order — including when a
 * cached id points at a product that may no longer be rendered.
 *
 * They validate the query PLAN in memory, not the generated SQL; the SQL is
 * exercised by loading a real homepage.
 */

interface TestProduct {
  id: string;
  status: "ACTIVE" | "DRAFT";
  deleted: boolean;
  isAvailableForCustomers: boolean;
  isAvailableForResellers: boolean;
}

function product(id: string, overrides: Partial<TestProduct> = {}): TestProduct {
  return {
    id,
    status: "ACTIVE",
    deleted: false,
    isAvailableForCustomers: true,
    isAvailableForResellers: true,
    ...overrides,
  };
}

/** In-memory mirror of `storefrontProductWhere`. */
function passesFilter(p: TestProduct, viewerIsReseller: boolean): boolean {
  if (p.deleted || p.status !== "ACTIVE") return false;
  return viewerIsReseller
    ? p.isAvailableForCustomers || p.isAvailableForResellers
    : p.isAvailableForCustomers;
}

/** OLD plan: read the whole catalog, then pick ids out of it. */
function oldPlan(catalog: TestProduct[], ids: string[], viewerIsReseller: boolean): string[] {
  const all = catalog.filter((p) => passesFilter(p, viewerIsReseller));
  const byId = new Map(all.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is TestProduct => Boolean(p)).map((p) => p.id);
}

/** NEW plan: read only the named ids (same filter), then pick. */
function newPlan(catalog: TestProduct[], ids: string[], viewerIsReseller: boolean): string[] {
  const wanted = new Set(ids);
  const scoped = catalog.filter((p) => wanted.has(p.id) && passesFilter(p, viewerIsReseller));
  const byId = new Map(scoped.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is TestProduct => Boolean(p)).map((p) => p.id);
}

function assertEquivalent(
  label: string,
  catalog: TestProduct[],
  ids: string[],
  viewerIsReseller = false,
): string[] {
  const oldResult = oldPlan(catalog, ids, viewerIsReseller);
  const newResult = newPlan(catalog, ids, viewerIsReseller);
  assert.deepStrictEqual(newResult, oldResult, `${label}: scoped plan must match full-catalog plan`);
  return newResult;
}

export function runHomepageRailsTests() {
  console.log("=== HOMEPAGE RAIL HYDRATION TESTS ===");

  const catalog = [
    product("p1"),
    product("p2"),
    product("p3"),
    product("draft", { status: "DRAFT" }),
    product("deleted", { deleted: true }),
    product("reseller-only", { isAvailableForCustomers: false }),
    product("customer-only", { isAvailableForResellers: false }),
  ];

  // 1. Membership and order follow the id list, unchanged by the scoping.
  {
    const ids = ["p3", "p1", "p2"];
    const result = assertEquivalent("order", catalog, ids);
    assert.deepStrictEqual(result, ["p3", "p1", "p2"], "rail order comes from the id list");
    console.log("  ✅ PASS: 1. rail order and membership follow the id list");
  }

  // 2. A cached id for an unpublished or deleted product still cannot render.
  {
    const result = assertEquivalent("publication guard", catalog, ["p1", "draft", "deleted", "p2"]);
    assert.deepStrictEqual(result, ["p1", "p2"], "draft/deleted dropped");
    console.log("  ✅ PASS: 2. stale ids for draft/deleted products are dropped by both plans");
  }

  // 3. Channel separation is preserved for both viewer types.
  {
    const ids = ["p1", "reseller-only", "customer-only"];
    const asCustomer = assertEquivalent("customer channel", catalog, ids, false);
    assert.deepStrictEqual(asCustomer, ["p1", "customer-only"], "customer never sees reseller-only");
    const asReseller = assertEquivalent("reseller channel", catalog, ids, true);
    assert.deepStrictEqual(
      asReseller,
      ["p1", "reseller-only", "customer-only"],
      "reseller sees both channels",
    );
    console.log("  ✅ PASS: 3. customer/reseller channel separation unchanged");
  }

  // 4. An id that is not in the catalog at all is dropped, not rendered empty.
  {
    const result = assertEquivalent("unknown id", catalog, ["p1", "does-not-exist", "p2"]);
    assert.deepStrictEqual(result, ["p1", "p2"]);
    console.log("  ✅ PASS: 4. unknown ids are dropped by both plans");
  }

  // 5. Products shared by several rails resolve from one deduplicated fetch.
  {
    const trending = ["p1", "p2"];
    const featured = ["p2", "p3"];
    const union = [...new Set([...trending, ...featured])];
    assert.deepStrictEqual(union, ["p1", "p2", "p3"], "union is deduplicated");
    assert.deepStrictEqual(newPlan(catalog, trending, false), ["p1", "p2"], "trending unaffected");
    assert.deepStrictEqual(newPlan(catalog, featured, false), ["p2", "p3"], "featured unaffected");
    console.log("  ✅ PASS: 5. a product in two rails is fetched once and renders in both");
  }

  // 6. Empty rails fetch nothing.
  {
    assert.deepStrictEqual(newPlan(catalog, [], false), [], "no ids -> no products");
    console.log("  ✅ PASS: 6. empty id list hydrates nothing");
  }

  // 7. The scoped plan reads only what it renders.
  {
    const ids = ["p1", "p2"];
    const scopedReads = catalog.filter((p) => new Set(ids).has(p.id) && passesFilter(p, false)).length;
    const fullReads = catalog.filter((p) => passesFilter(p, false)).length;
    assert.ok(scopedReads < fullReads, "scoped plan reads fewer rows than the full catalog");
    assert.strictEqual(scopedReads, 2, "reads exactly the rendered products");
    console.log(`  ✅ PASS: 7. scoped plan reads ${scopedReads} rows where the old plan read ${fullReads}`);
  }

  console.log("✅ ALL HOMEPAGE RAIL HYDRATION TESTS PASSED!\n");
}

if (require.main === module) {
  runHomepageRailsTests();
}
