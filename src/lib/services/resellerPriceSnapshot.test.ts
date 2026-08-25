import assert from "node:assert";
import { toCartProduct } from "@/lib/cart/operations";
import type { Product } from "@/lib/types";

/**
 * Unit regression tests for M8 Reseller Selling Price Snapshot & Pricing Rules Consistency.
 */
export function runResellerPriceSnapshotTests() {
  console.log("=== M8 RESELLER PRICE SNAPSHOT & PRICING RULES TESTS ===");

  const mockProduct: Product = {
    id: "prod_m8_1",
    slug: "m8-test-product",
    name: "M8 Test Product",
    brand: "Bitoron",
    categorySlug: "general",
    sku: "M8-TEST",
    price: 500,
    originalPrice: 600,
    discountPercent: 17,
    profit: 100,
    resellerCost: 400,
    minSellingPrice: 450,
    rating: 4.8,
    reviewCount: 10,
    soldCount: 50,
    inStock: true,
    stock: 25,
    images: ["/products/m8-1.png"],
    tone: "orange",
  };

  // 1. Preserves explicit reseller-selected selling price when above MSP
  {
    const cartProd = toCartProduct(mockProduct, 550);
    assert.strictEqual(cartProd.price, 550, "Explicit reseller selling price (550) is preserved");
    assert.strictEqual(cartProd.resellerSellingPrice, 550, "resellerSellingPrice tag is recorded");
    assert.strictEqual(cartProd.profit, 150, "Profit reflects custom selling price (550 - 400 = 150)");
    console.log("  ✅ PASS: 1. Preserves explicit reseller selling price");
  }

  // 2. Non-selected reseller price does not freeze old cart price
  {
    const cartProd = toCartProduct(mockProduct, undefined);
    assert.strictEqual(cartProd.price, 500, "Price falls back to live base product price (500)");
    assert.strictEqual(cartProd.resellerSellingPrice, undefined, "resellerSellingPrice remains undefined");
    assert.strictEqual(cartProd.profit, 100, "Profit reflects standard catalog profit (100)");
    console.log("  ✅ PASS: 2. Non-selected reseller price fallback");
  }

  // 3. Reject custom reseller price below MSP floor and fall back to base price
  {
    const cartProd = toCartProduct(mockProduct, 420); // 420 < MSP (450)
    assert.strictEqual(cartProd.price, 500, "Price below MSP floor falls back to base price (500)");
    assert.strictEqual(cartProd.resellerSellingPrice, undefined, "resellerSellingPrice is cleared");
    console.log("  ✅ PASS: 3. Custom price below MSP floor rejected");
  }

  // 4. MSP rule: minSellingPrice ?? product.price fallback when minSellingPrice is unconfigured (0)
  {
    const prodNoMsp: Product = { ...mockProduct, minSellingPrice: 0 };
    const cartProd = toCartProduct(prodNoMsp, undefined); // No custom reseller price -> falls back to base price (500)
    assert.strictEqual(cartProd.price, 500, "When minSellingPrice is 0 (unconfigured), MSP falls back to product.price (500)");
    console.log("  ✅ PASS: 4. MSP fallback to product.price when minSellingPrice is unconfigured");
  }

  console.log("✅ ALL M8 RESELLER PRICE SNAPSHOT TESTS PASSED!\n");
}

if (require.main === module) {
  runResellerPriceSnapshotTests();
}
