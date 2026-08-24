import assert from "node:assert";
import { storefrontProductService } from "./storefrontProductService";
import type { Product } from "@/lib/types";

/**
 * Regression tests for the viewer-aware storefront product projection (H2) and
 * DB-backed variant option marking (C1).
 *
 * H2 rule: `profit`, `resellerCost` and `minSellingPrice` are business-
 * sensitive wholesale data. They must be zeroed for non-reseller viewers (the
 * default — these objects are serialized into customer-facing page payloads)
 * and fully populated for reseller viewers.
 */

const prismaRecord = {
  id: "prod_1",
  name: "Test Product",
  slug: "test-product",
  status: "ACTIVE",
  price: 500,
  compareAtPrice: 600,
  cost: 300,
  resellerPrice: 350,
  minSellingPrice: 450,
  ratingAverage: 4.2,
  ratingCount: 8,
  category: { slug: "test", name: "Test" },
  brand: { name: "Bitoron" },
  images: [],
  variants: [
    {
      id: "var_1",
      sku: "TP-RED",
      name: "Red",
      price: 550,
      inventory: { quantity: 10, reserved: 2 },
    },
    {
      id: "var_2",
      sku: "TP-BLUE",
      name: "Blue",
      price: 520,
      inventory: { quantity: 0, reserved: 0 },
    },
  ],
} as Parameters<typeof storefrontProductService.mapPrismaToProduct>[0];

export function runStorefrontViewerPricingTests() {
  console.log("=== STOREFRONT VIEWER PRICING PROJECTION REGRESSION TESTS ===");

  // 1. Default (non-reseller viewer): wholesale money fields are stripped
  {
    const product = storefrontProductService.mapPrismaToProduct(prismaRecord);
    assert.strictEqual(product.profit, 0, "profit stripped for non-reseller viewers");
    assert.strictEqual(product.resellerCost, 0, "resellerCost stripped for non-reseller viewers");
    assert.strictEqual(product.minSellingPrice, 0, "minSellingPrice stripped for non-reseller viewers");
    console.log("  ✅ PASS: 1. customers/guests never receive cost/margin data");
  }

  // 2. Reseller viewer keeps the real wholesale values
  {
    const product = storefrontProductService.mapPrismaToProduct(prismaRecord, true);
    assert.strictEqual(product.profit, 150, "profit kept for resellers (500 - 350)");
    assert.strictEqual(product.resellerCost, 350, "resellerCost kept for resellers");
    assert.strictEqual(product.minSellingPrice, 450, "minSellingPrice kept for resellers");
    console.log("  ✅ PASS: 2. reseller viewers still receive full reseller pricing");
  }

  // 3. Retail fields are identical in both projections — stripping is surgical
  {
    const customer = storefrontProductService.mapPrismaToProduct(prismaRecord);
    const reseller = storefrontProductService.mapPrismaToProduct(prismaRecord, true);
    for (const field of ["id", "slug", "name", "price", "originalPrice", "discountPercent", "stock", "inStock", "rating", "reviewCount"] as const) {
      assert.strictEqual(
        customer[field],
        reseller[field],
        `${field} must not differ between viewer projections`,
      );
    }
    console.log("  ✅ PASS: 3. retail-facing fields are identical in both projections");
  }

  // 4. DB-built variant options carry the real ProductVariant.id and price
  {
    const service = storefrontProductService as unknown as {
      buildVariantGroups(
        variants?: unknown[],
      ): Array<{ options: Array<{ id: string; variantId?: string; label: string; price?: number; stock?: number }> }>;
    };
    const groups = service.buildVariantGroups(prismaRecord.variants ?? []);
    assert.strictEqual(groups.length, 1, "DB variants produce one option group");
    const options = groups[0].options;
    assert.strictEqual(options[0].variantId, "var_1", "option maps to its ProductVariant.id");
    assert.strictEqual(options[0].id, "var_1", "option id stays the variant id (selected-state key)");
    assert.strictEqual(options[0].price, 550, "variant price exposed on the option");
    assert.strictEqual(options[0].stock, 8, "stock = quantity - reserved");
    console.log("  ✅ PASS: 4. DB-built variant options carry variantId + price (C1)");
  }

  // 5. Type-level sanity: projection still satisfies the public Product shape
  {
    const product: Product = storefrontProductService.mapPrismaToProduct(prismaRecord);
    assert.ok(product.id && product.slug, "projection remains a valid Product");
    console.log("  ✅ PASS: 5. projection remains a valid Product");
  }

  console.log("  Storefront viewer pricing projection: all tests passed.\n");
}
