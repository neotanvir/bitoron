import assert from "node:assert";
import {
  addItem,
  calculateTotals,
  clampCartQuantity,
  removeItem,
  toCartProduct,
  updateItemQuantity,
} from "./operations";
import type { CartItem, CartProduct } from "./types";
import type { Product } from "@/lib/types";

/**
 * Regression tests for variant-aware cart operations (C1). Guards:
 *  - carts saved before variant threading keep working unchanged,
 *  - products without DB variants keep current behavior,
 *  - the same product in different variants becomes separate lines,
 *  - the variant's own price/label/id are frozen into the line snapshot.
 */

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: "prod_1",
    slug: "test-product",
    name: "Test Product",
    brand: "Bitoron",
    categorySlug: "test",
    sku: "TP-1",
    price: 500,
    originalPrice: 600,
    discountPercent: 17,
    profit: 150,
    resellerCost: 350,
    minSellingPrice: 450,
    rating: 4.5,
    reviewCount: 10,
    soldCount: 40,
    inStock: true,
    stock: 25,
    images: ["/products/test-1.svg"],
    tone: "amber",
    ...overrides,
  };
}

function makeCartProduct(overrides: Partial<CartProduct> = {}): CartProduct {
  return {
    id: "prod_1",
    slug: "test-product",
    name: "Test Product",
    brand: "Bitoron",
    price: 500,
    originalPrice: 600,
    profit: 150,
    image: "/products/test-1.svg",
    tone: "amber",
    inStock: true,
    ...overrides,
  };
}

/** A cart line exactly as saved by the pre-variant app (no variantId key). */
function legacyLine(quantity = 1): CartItem {
  return { product: makeCartProduct(), quantity };
}

export function runCartVariantOperationTests() {
  console.log("=== CART VARIANT OPERATIONS REGRESSION TESTS ===");

  // 1. toCartProduct without a variant is byte-identical to the pre-variant snapshot
  {
    const snapshot = toCartProduct(makeProduct());
    assert.strictEqual(snapshot.variantId, undefined, "no variantId without a selected variant");
    assert.strictEqual(snapshot.variantLabel, undefined, "no variantLabel without a selected variant");
    assert.strictEqual(snapshot.price, 500, "product-level price used without a variant");
    assert.strictEqual(snapshot.profit, 150, "product-level profit used without a variant");
    console.log("  ✅ PASS: 1. variant-less snapshot keeps the exact pre-variant shape");
  }

  // 2. toCartProduct freezes the variant's id/label/price into the snapshot
  {
    const snapshot = toCartProduct(makeProduct(), undefined, {
      id: "var_red",
      label: "Red",
      price: 550,
    });
    assert.strictEqual(snapshot.variantId, "var_red", "variantId frozen into snapshot");
    assert.strictEqual(snapshot.variantLabel, "Red", "variantLabel frozen into snapshot");
    assert.strictEqual(snapshot.price, 550, "variant price used as the snapshot price");
    console.log("  ✅ PASS: 2. selected variant id/label/price frozen into the cart line");
  }

  // 3. Variant without its own price falls back to the product price
  {
    const snapshot = toCartProduct(makeProduct(), undefined, { id: "var_xl", label: "XL" });
    assert.strictEqual(snapshot.price, 500, "product price used when variant has no price");
    assert.strictEqual(snapshot.variantId, "var_xl", "variantId still recorded");
    console.log("  ✅ PASS: 3. variant without a price uses the product-level price");
  }

  // 4. Custom reseller price still wins over the variant price (MSP floor respected)
  {
    const snapshot = toCartProduct(makeProduct(), 700, { id: "var_red", label: "Red", price: 550 });
    assert.strictEqual(snapshot.price, 700, "custom reseller price wins");
    assert.strictEqual(snapshot.resellerSellingPrice, 700, "custom price recorded as resellerSellingPrice");
    assert.strictEqual(snapshot.variantId, "var_red", "variant still pinned alongside custom price");
    console.log("  ✅ PASS: 4. custom reseller price wins over variant price, variant still pinned");
  }

  // 5. Same product, different variants → two separate lines
  {
    const red = makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 });
    const blue = makeCartProduct({ variantId: "var_blue", variantLabel: "Blue", price: 520 });
    let items = addItem([], red, 1);
    items = addItem(items, blue, 2);
    assert.strictEqual(items.length, 2, "same product in two variants is two lines");
    assert.deepStrictEqual(
      items.map((i) => i.product.variantId),
      ["var_red", "var_blue"],
      "line order preserved",
    );
    console.log("  ✅ PASS: 5. same product in different variants creates separate lines");
  }

  // 6. Same product, same variant → quantities merged into one line
  {
    const red = makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 });
    let items = addItem([], red, 1);
    items = addItem(items, makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 }), 2);
    assert.strictEqual(items.length, 1, "same variant merges into one line");
    assert.strictEqual(items[0].quantity, 3, "quantities summed");
    console.log("  ✅ PASS: 6. same product+variant merges quantities");
  }

  // 7. Legacy compat: re-adding a variant-less product to a legacy line merges
  {
    const items = addItem([legacyLine(1)], makeCartProduct(), 2);
    assert.strictEqual(items.length, 1, "legacy line + variant-less add merges");
    assert.strictEqual(items[0].quantity, 3, "quantities summed");
    assert.strictEqual(items[0].product.variantId, undefined, "line stays variant-less");
    console.log("  ✅ PASS: 7. pre-variant carts keep merging exactly as before");
  }

  // 8. Legacy line + variant line of the same product coexist independently
  {
    const red = makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 });
    const items = addItem([legacyLine(1)], red, 1);
    assert.strictEqual(items.length, 2, "legacy line untouched by the variant line");
    console.log("  ✅ PASS: 8. legacy line and variant line of the same product coexist");
  }

  // 9. removeItem(productId, variantId) removes only that variant line
  {
    const red = makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 });
    const blue = makeCartProduct({ variantId: "var_blue", variantLabel: "Blue", price: 520 });
    let items = addItem([], red, 1);
    items = addItem(items, blue, 1);
    items = removeItem(items, "prod_1", "var_red");
    assert.strictEqual(items.length, 1, "only the addressed variant line is removed");
    assert.strictEqual(items[0].product.variantId, "var_blue", "the other variant line survives");
    console.log("  ✅ PASS: 9. removeItem with variantId removes only that line");
  }

  // 10. removeItem without variantId never deletes a variant line
  {
    const red = makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 });
    const items = addItem([legacyLine(1)], red, 1);
    const afterLegacyRemoval = removeItem(items, "prod_1");
    assert.strictEqual(afterLegacyRemoval.length, 1, "legacy removal leaves the variant line");
    assert.strictEqual(afterLegacyRemoval[0].product.variantId, "var_red", "variant line survives");
    console.log("  ✅ PASS: 10. variant-less removal leaves variant lines alone");
  }

  // 11. updateItemQuantity addresses exactly one line
  {
    const red = makeCartProduct({ variantId: "var_red", variantLabel: "Red", price: 550 });
    const blue = makeCartProduct({ variantId: "var_blue", variantLabel: "Blue", price: 520 });
    let items = addItem([], red, 1);
    items = addItem(items, blue, 1);
    items = updateItemQuantity(items, "prod_1", 5, "var_blue");
    assert.strictEqual(items[0].quantity, 1, "red line untouched");
    assert.strictEqual(items[1].quantity, 5, "blue line updated");
    console.log("  ✅ PASS: 11. updateItemQuantity targets the addressed variant line");
  }

  // 12. Totals sum across variant lines of the same product
  {
    const red = makeCartProduct({ variantId: "var_red", price: 550 });
    const blue = makeCartProduct({ variantId: "var_blue", price: 520 });
    const items = addItem(addItem([], red, 1), blue, 2);
    const totals = calculateTotals(items);
    assert.strictEqual(totals.lineCount, 2, "two lines counted");
    assert.strictEqual(totals.itemCount, 3, "three units counted");
    assert.strictEqual(totals.subtotal, 550 + 520 * 2, "subtotal uses each variant's own price");
    console.log("  ✅ PASS: 12. totals sum correctly across variant lines");
  }

  // 13. Quantity clamping unchanged
  {
    assert.strictEqual(clampCartQuantity(0), 1, "min clamp");
    assert.strictEqual(clampCartQuantity(150), 99, "max clamp");
    console.log("  ✅ PASS: 13. quantity clamping unchanged");
  }

  console.log("  Cart variant operations: all tests passed.\n");
}
