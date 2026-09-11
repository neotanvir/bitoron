import assert from "node:assert";
import {
  NEW_VARIANT_DEFAULT_STOCK,
  combinationKey,
  generateVariantsFromAttributes,
} from "./variantMatrix";
import type { ProductAttribute, ProductVariant } from "@/lib/admin/store/types";

/**
 * Unit regression tests for the admin product variant matrix — Cartesian
 * generation plus the edit-preserving merge that replaced the old wholesale
 * `patch({ variants })`.
 */

function attr(name: string, options: string[]): ProductAttribute {
  return { id: `attr_${name}`, name, options };
}

/** Pulls the fields an admin can edit, for concise assertions. */
function edited(v: ProductVariant) {
  return { sku: v.sku, price: v.price, stock: v.stock };
}

function byName(variants: ProductVariant[], name: string): ProductVariant {
  const found = variants.find((v) => v.name === name);
  assert.ok(found, `expected a variant named "${name}", got: ${variants.map((v) => v.name).join(", ")}`);
  return found;
}

export function runVariantMatrixUnitTests() {
  console.log("=== PRODUCT VARIANT MATRIX REGRESSION TESTS ===");

  // 1. Combination key is order-independent.
  {
    const a = combinationKey({ Color: "Red", Size: "S" });
    const b = combinationKey({ Size: "S", Color: "Red" });
    assert.strictEqual(a, b, "key must not depend on attribute insertion order");
    assert.strictEqual(a, "color=red|size=s");
    console.log("  ✅ PASS: 1. Combination key is order-independent");
  }

  // 2. Combination key normalizes case and surrounding whitespace.
  {
    assert.strictEqual(
      combinationKey({ Color: "Red", Size: "S" }),
      combinationKey({ "  color  ": "  RED  ", SIZE: " s " }),
      "trim + lowercase on both names and values",
    );
    console.log("  ✅ PASS: 2. Combination key normalizes case and whitespace");
  }

  // 3. Adding an option preserves every edited field on surviving combinations.
  {
    const before = generateVariantsFromAttributes(
      [attr("Color", ["Red", "Blue"]), attr("Size", ["S", "M"])],
      0,
      "",
    );
    assert.strictEqual(before.length, 4, "2x2 Cartesian product");

    // Simulate admin edits on two rows.
    const editedBefore = before.map((v) =>
      v.name === "Red / S"
        ? { ...v, sku: "CUSTOM-RED-S", price: 111, stock: 7, cost: 55, compareAtPrice: 150 }
        : v.name === "Blue / M"
          ? { ...v, sku: "CUSTOM-BLU-M", price: 444, stock: 3 }
          : v,
    );
    const redSId = byName(editedBefore, "Red / S").id;

    const after = generateVariantsFromAttributes(
      [attr("Color", ["Red", "Blue"]), attr("Size", ["S", "M", "L"])],
      0,
      "",
      editedBefore,
    );
    assert.strictEqual(after.length, 6, "adding L yields 2x3");

    const redS = byName(after, "Red / S");
    assert.deepStrictEqual(edited(redS), { sku: "CUSTOM-RED-S", price: 111, stock: 7 });
    assert.strictEqual(redS.cost, 55, "cost preserved");
    assert.strictEqual(redS.compareAtPrice, 150, "compareAtPrice preserved");
    assert.strictEqual(redS.id, redSId, "form-session id preserved");
    assert.deepStrictEqual(edited(byName(after, "Blue / M")), {
      sku: "CUSTOM-BLU-M",
      price: 444,
      stock: 3,
    });
    console.log("  ✅ PASS: 3. Adding an option preserves edits on surviving combinations");
  }

  // 4. Removing an option keeps survivors and drops only the obsolete rows.
  {
    const withL = generateVariantsFromAttributes(
      [attr("Color", ["Red", "Blue"]), attr("Size", ["S", "M", "L"])],
      0,
      "",
    );
    const editedWithL = withL.map((v) =>
      v.name === "Red / S"
        ? { ...v, sku: "KEEP-RED-S", price: 111, stock: 7 }
        : v.name === "Red / L"
          ? { ...v, sku: "DOOMED-RED-L", price: 999, stock: 4 }
          : v,
    );

    const after = generateVariantsFromAttributes(
      [attr("Color", ["Red", "Blue"]), attr("Size", ["S", "M"])],
      0,
      "",
      editedWithL,
    );
    assert.strictEqual(after.length, 4, "obsolete L combinations removed");
    assert.deepStrictEqual(edited(byName(after, "Red / S")), {
      sku: "KEEP-RED-S",
      price: 111,
      stock: 7,
    });
    assert.ok(
      !after.some((v) => v.name.endsWith("/ L") || v.sku === "DOOMED-RED-L"),
      "no obsolete combination survives",
    );
    console.log("  ✅ PASS: 4. Removing an option drops only obsolete combinations");
  }

  // 5. Genuinely new combinations receive defaults, not a neighbour's values.
  {
    const before = generateVariantsFromAttributes([attr("Size", ["S"])], 0, "");
    const editedBefore = before.map((v) => ({ ...v, sku: "EDITED-S", price: 500, stock: 2 }));

    const after = generateVariantsFromAttributes([attr("Size", ["S", "M"])], 250, "BASE", editedBefore);
    const fresh = byName(after, "M");
    assert.strictEqual(fresh.sku, "BASE-M", "generated SKU from base SKU");
    assert.strictEqual(fresh.price, 250, "base price applied to new combination");
    assert.strictEqual(fresh.stock, NEW_VARIANT_DEFAULT_STOCK, "default stock of 10");
    assert.strictEqual(fresh.compareAtPrice, null);
    assert.strictEqual(fresh.cost, 0);
    // And the edited one is untouched by the base price.
    assert.deepStrictEqual(edited(byName(after, "S")), { sku: "EDITED-S", price: 500, stock: 2 });
    console.log("  ✅ PASS: 5. New combinations receive defaults");
  }

  // 6. Identical regeneration is idempotent.
  {
    const attrs = [attr("Color", ["Red", "Blue"]), attr("Size", ["S", "M"])];
    const first = generateVariantsFromAttributes(attrs, 0, "").map((v) => ({
      ...v,
      sku: `X-${v.name}`,
      price: 42,
      stock: 5,
    }));
    const second = generateVariantsFromAttributes(attrs, 0, "", first);
    const third = generateVariantsFromAttributes(attrs, 0, "", second);
    assert.deepStrictEqual(second, first, "regenerating with unchanged attributes changes nothing");
    assert.deepStrictEqual(third, second, "and stays stable on a further pass");
    console.log("  ✅ PASS: 6. Identical regeneration is idempotent");
  }

  // 7. Duplicate/blank options remain deduplicated (existing Cartesian behaviour).
  {
    const variants = generateVariantsFromAttributes(
      [attr("Color", ["Red", "Red", " Red ", "", "  ", "Blue"])],
      0,
      "",
    );
    assert.strictEqual(variants.length, 2, "duplicates and blanks collapse to Red + Blue");
    assert.deepStrictEqual(
      variants.map((v) => v.name),
      ["Red", "Blue"],
      "declaration order preserved",
    );
    console.log("  ✅ PASS: 7. Duplicate options remain deduplicated");
  }

  // 8. Zero/empty attributes produce an empty variant list.
  {
    assert.deepStrictEqual(generateVariantsFromAttributes([], 0, ""), []);
    assert.deepStrictEqual(generateVariantsFromAttributes([attr("Color", [])], 0, ""), []);
    assert.deepStrictEqual(generateVariantsFromAttributes([attr("", ["Red"])], 0, ""), []);
    assert.deepStrictEqual(
      generateVariantsFromAttributes([attr("Color", ["  ", ""])], 0, ""),
      [],
      "blank-only options are not a combination",
    );
    // An attribute set that produces nothing must not resurrect old variants.
    const stale = generateVariantsFromAttributes([attr("Color", ["Red"])], 0, "");
    assert.deepStrictEqual(generateVariantsFromAttributes([], 0, "", stale), []);
    console.log("  ✅ PASS: 8. Zero/empty attributes produce an empty list");
  }

  // 9. A save/reload jsonb key-order change still matches.
  //    PostgreSQL jsonb reorders keys (shorter first, then bytewise), so a
  //    variant saved as {Color,Size} comes back as {Size,Color}. Matching must
  //    survive that, otherwise every edit is lost on the first post-save
  //    regeneration.
  {
    const reloaded: ProductVariant[] = [
      {
        id: "cuid_from_db_1",
        name: "S / Red",
        sku: "DB-RED-S",
        price: 321,
        compareAtPrice: null,
        cost: 12,
        stock: 9,
        // Key order as PostgreSQL returns it, and label order to match.
        attributes: { Size: "S", Color: "Red" },
      },
    ];
    const after = generateVariantsFromAttributes(
      [attr("Color", ["Red"]), attr("Size", ["S"])],
      0,
      "",
      reloaded,
    );
    assert.strictEqual(after.length, 1);
    const matched = after[0];
    assert.deepStrictEqual(edited(matched), { sku: "DB-RED-S", price: 321, stock: 9 });
    assert.strictEqual(matched.cost, 12, "cost survives the reload round-trip");
    assert.strictEqual(matched.id, "cuid_from_db_1", "persisted id is kept");
    assert.strictEqual(matched.name, "Red / S", "label adopts current attribute order");
    console.log("  ✅ PASS: 9. jsonb key-order change still matches on reload");
  }

  // 10. Optional fields: a variant missing cost/compareAtPrice must not crash
  //     and must fall back to generated defaults rather than undefined.
  {
    const sparse: ProductVariant[] = [
      { id: "v1", name: "Red", sku: "SPARSE-RED", price: 10, stock: 3, attributes: { Color: "Red" } },
    ];
    const after = generateVariantsFromAttributes([attr("Color", ["Red"])], 0, "", sparse);
    assert.strictEqual(after[0].sku, "SPARSE-RED");
    assert.strictEqual(after[0].cost, 0, "missing cost falls back to the generated default");
    assert.strictEqual(after[0].compareAtPrice, null, "missing compareAtPrice falls back to null");
    // A deliberately cleared compareAtPrice (null) stays null, not overwritten.
    const cleared: ProductVariant[] = [{ ...sparse[0], compareAtPrice: null, cost: 0 }];
    const afterCleared = generateVariantsFromAttributes([attr("Color", ["Red"])], 0, "", cleared);
    assert.strictEqual(afterCleared[0].compareAtPrice, null);
    console.log("  ✅ PASS: 10. Optional cost/compareAtPrice handled safely");
  }

  console.log("=== ALL VARIANT MATRIX TESTS PASSED ===\n");
}

if (require.main === module) {
  try {
    runVariantMatrixUnitTests();
  } catch (err) {
    console.error("❌ VARIANT MATRIX TEST FAILED:", err);
    process.exit(1);
  }
}
