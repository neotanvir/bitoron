import assert from "node:assert";
import {
  DEFAULT_PRIORITY,
  HOMEPAGE_SECTION_MAX_PRODUCTS,
  buildPlacementPlan,
  comparePlacements,
  normalizeProductCount,
  orderPlacements,
  sectionLabel,
  validatePriority,
  type PlacementRow,
} from "./productPlacement";

/**
 * Unit regression tests for manually curated homepage rails: membership,
 * per-section priority independence, the 10-product cap, and deterministic
 * ordering.
 */

function row(productId: string, priority: number, msOffset = 0, id = productId): PlacementRow {
  return {
    productId,
    section: "TRENDING",
    priority,
    createdAt: new Date(1_700_000_000_000 + msOffset),
    id,
  };
}

export function runHomepagePlacementUnitTests() {
  console.log("=== HOMEPAGE PRODUCT PLACEMENT REGRESSION TESTS ===");

  // 1. Priority ordering: ascending, 1 first.
  {
    const ordered = orderPlacements([row("c", 3), row("a", 1), row("b", 2)]);
    assert.deepStrictEqual(ordered.map((r) => r.productId), ["a", "b", "c"]);
    console.log("  ✅ PASS: 1. Products sort by ascending priority");
  }

  // 2. Duplicate priorities fall back to a deterministic secondary ordering.
  {
    const a = row("a", 1, 200);
    const b = row("b", 1, 100);
    const c = row("c", 1, 300);
    const ordered = orderPlacements([a, b, c]);
    assert.deepStrictEqual(
      ordered.map((r) => r.productId),
      ["b", "a", "c"],
      "oldest placement first when priorities tie",
    );
    // And identical timestamps fall through to id, never to input order.
    const x = row("x", 1, 0, "id_2");
    const y = row("y", 1, 0, "id_1");
    assert.deepStrictEqual(orderPlacements([x, y]).map((r) => r.id), ["id_1", "id_2"]);
    assert.deepStrictEqual(orderPlacements([y, x]).map((r) => r.id), ["id_1", "id_2"]);
    console.log("  ✅ PASS: 2. Duplicate priorities order deterministically");
  }

  // 3. The 10-product cap is enforced, and a smaller configured count shrinks it.
  {
    const many = Array.from({ length: 25 }, (_, i) => row(`p${i}`, i + 1));
    assert.strictEqual(orderPlacements(many).length, HOMEPAGE_SECTION_MAX_PRODUCTS, "capped at 10");
    assert.strictEqual(orderPlacements(many, 4).length, 4, "admin count can shrink the rail");
    assert.strictEqual(
      orderPlacements(many, 99).length,
      HOMEPAGE_SECTION_MAX_PRODUCTS,
      "a larger count cannot exceed the hard cap",
    );
    assert.strictEqual(orderPlacements(many, 0).length, 0);
    console.log("  ✅ PASS: 3. Maximum of 10 enforced, configured count can only shrink");
  }

  // 4. Priority validation.
  {
    assert.ok(!validatePriority(0).ok, "0 rejected");
    assert.ok(!validatePriority(-1).ok, "negative rejected");
    assert.ok(!validatePriority(1.5).ok, "non-integer rejected");
    assert.ok(!validatePriority("abc").ok, "non-numeric rejected");
    assert.ok(!validatePriority(1000).ok, "out of range rejected");
    const ok = validatePriority("3");
    assert.ok(ok.ok && ok.value === 3, "numeric string accepted");
    const blank = validatePriority("");
    assert.ok(blank.ok && blank.value === DEFAULT_PRIORITY, "blank means default, not an error");
    console.log("  ✅ PASS: 4. Invalid priorities rejected, blank defaults");
  }

  // 5. Each section is decided independently.
  {
    const plan = buildPlacementPlan([
      { section: "TRENDING", enabled: true, priority: 2 },
      { section: "FEATURED", enabled: false },
      { section: "BEST_SELLING", enabled: true, priority: 1 },
    ]);
    assert.ok(plan.ok);
    if (!plan.ok) return;
    assert.deepStrictEqual(
      plan.upserts,
      [
        { section: "TRENDING", priority: 2 },
        { section: "BEST_SELLING", priority: 1 },
      ],
      "only ticked sections are written",
    );
    assert.deepStrictEqual(plan.removals, ["FEATURED"], "unticked sections are removed");
    console.log("  ✅ PASS: 5. Section membership is independent");
  }

  // 6. The same product may belong to several sections with different priorities.
  {
    const plan = buildPlacementPlan([
      { section: "TRENDING", enabled: true, priority: 1 },
      { section: "FEATURED", enabled: true, priority: 7 },
      { section: "BEST_SELLING", enabled: true, priority: 3 },
    ]);
    assert.ok(plan.ok);
    if (!plan.ok) return;
    assert.strictEqual(plan.upserts.length, 3);
    const priorities = Object.fromEntries(plan.upserts.map((u) => [u.section, u.priority]));
    assert.deepStrictEqual(priorities, { TRENDING: 1, FEATURED: 7, BEST_SELLING: 3 });
    assert.deepStrictEqual(plan.removals, [], "nothing removed");
    console.log("  ✅ PASS: 6. One product, several sections, independent priorities");
  }

  // 7. Removing one section leaves the others untouched.
  {
    const plan = buildPlacementPlan([
      { section: "TRENDING", enabled: false },
      { section: "FEATURED", enabled: true, priority: 4 },
      { section: "BEST_SELLING", enabled: true, priority: 5 },
    ]);
    assert.ok(plan.ok);
    if (!plan.ok) return;
    assert.deepStrictEqual(plan.removals, ["TRENDING"]);
    assert.ok(
      plan.upserts.some((u) => u.section === "FEATURED" && u.priority === 4),
      "Featured priority unaffected by the Trending removal",
    );
    assert.ok(plan.upserts.some((u) => u.section === "BEST_SELLING" && u.priority === 5));
    console.log("  ✅ PASS: 7. Removing one section does not disturb the others");
  }

  // 8. An invalid priority fails the whole plan with a labelled message.
  {
    const plan = buildPlacementPlan([{ section: "FEATURED", enabled: true, priority: "0" }]);
    assert.ok(!plan.ok, "rejected");
    if (plan.ok) return;
    assert.ok(plan.error.includes("Featured Products"), "error names the section");
    console.log("  ✅ PASS: 8. Invalid priority rejected with a labelled error");
  }

  // 9. A product with nothing ticked joins no section — the default for new products.
  {
    const plan = buildPlacementPlan([
      { section: "TRENDING", enabled: false },
      { section: "FEATURED", enabled: false },
      { section: "BEST_SELLING", enabled: false },
    ]);
    assert.ok(plan.ok);
    if (!plan.ok) return;
    assert.deepStrictEqual(plan.upserts, [], "no memberships created");
    assert.strictEqual(plan.removals.length, 3);
    // An empty submission behaves the same way — nothing silently joins a rail.
    const empty = buildPlacementPlan([]);
    assert.ok(empty.ok && empty.upserts.length === 0 && empty.removals.length === 3);
    console.log("  ✅ PASS: 9. Products never join a section unexpectedly");
  }

  // 10. Product count normalisation for the Homepage Manager.
  {
    assert.strictEqual(normalizeProductCount(5), 5);
    assert.strictEqual(normalizeProductCount(0), 1, "clamped up to 1");
    assert.strictEqual(normalizeProductCount(-3), 1);
    assert.strictEqual(normalizeProductCount(50), HOMEPAGE_SECTION_MAX_PRODUCTS, "clamped to 10");
    assert.strictEqual(normalizeProductCount("7"), 7, "numeric string accepted");
    assert.strictEqual(normalizeProductCount("abc"), HOMEPAGE_SECTION_MAX_PRODUCTS, "garbage → default");
    assert.strictEqual(normalizeProductCount(3.9), 3, "floored");
    console.log("  ✅ PASS: 10. Product count clamped to 1..10");
  }

  // 11. comparePlacements is a total order (sorting is stable and reversible).
  {
    const rows = [row("a", 2, 0), row("b", 1, 50), row("c", 2, 10)];
    const forward = [...rows].sort(comparePlacements).map((r) => r.productId);
    const backward = [...rows].reverse().sort(comparePlacements).map((r) => r.productId);
    assert.deepStrictEqual(forward, backward, "input order never affects the result");
    assert.deepStrictEqual(forward, ["b", "a", "c"]);
    console.log("  ✅ PASS: 11. Ordering is independent of input order");
  }

  // 12. Section labels are stable (used in validation messages and the UI).
  {
    assert.strictEqual(sectionLabel("TRENDING"), "Trending Products");
    assert.strictEqual(sectionLabel("FEATURED"), "Featured Products");
    assert.strictEqual(sectionLabel("BEST_SELLING"), "Best Selling");
    console.log("  ✅ PASS: 12. Section labels are stable");
  }

  console.log("=== ALL HOMEPAGE PLACEMENT TESTS PASSED ===\n");
}

if (require.main === module) {
  try {
    runHomepagePlacementUnitTests();
  } catch (err) {
    console.error("❌ HOMEPAGE PLACEMENT TEST FAILED:", err);
    process.exit(1);
  }
}
