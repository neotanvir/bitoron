import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { storefrontProductService } from "./storefrontProductService";

/**
 * Regression tests for the catalog image payload (O1).
 *
 * Storefront LIST queries fetch only the PRIMARY product image, because every
 * consumer of a product from a list query reads `images[0]` and nothing else:
 * ProductCard (homepage rails, /products, related products, cart
 * recommendations), SearchSuggestionList, and the cart line snapshot in
 * lib/cart/operations.ts. In production that drops 670 ProductImage rows (and
 * their joined MediaAsset rows) to at most one per product.
 *
 * The product detail GALLERY must keep every image. It is built from
 * `getProductBySlug`, which runs its own `include`-based query with no take —
 * a separate code path that this narrowing must never touch. The source guards
 * below pin both halves of that contract, since asserting them for real would
 * need a live database.
 */

type PrismaRecord = Parameters<typeof storefrontProductService.mapPrismaToProduct>[0];

function recordWithImages(images: { url: string }[]): PrismaRecord {
  return {
    id: "prod_img",
    name: "Image Test Product",
    slug: "image-test-product",
    status: "ACTIVE",
    price: 100,
    compareAtPrice: 120,
    cost: 60,
    resellerPrice: 70,
    minSellingPrice: 90,
    ratingAverage: 4,
    ratingCount: 3,
    category: { slug: "test", name: "Test" },
    brand: { name: "Bitoron" },
    images,
    variants: [{ id: "v1", sku: "IMG-1", name: "Default", inventory: { quantity: 5, reserved: 0 } }],
  } as unknown as PrismaRecord;
}

export function runCatalogImagePayloadTests() {
  console.log("=== CATALOG IMAGE PAYLOAD (O1) TESTS ===");

  const servicePath = resolve(process.cwd(), "src/lib/services/storefrontProductService.ts");
  const source = readFileSync(servicePath, "utf8");

  // 1. The shared LIST select fetches exactly one image, in position order.
  {
    const selectBlock = source.slice(
      source.indexOf("const STOREFRONT_PRODUCT_SELECT"),
      source.indexOf("satisfies Prisma.ProductSelect"),
    );
    assert.ok(selectBlock.length > 0, "STOREFRONT_PRODUCT_SELECT must exist");
    assert.ok(/take:\s*1/.test(selectBlock), "list select must cap images at take: 1");
    assert.ok(
      /orderBy:\s*\{\s*position:\s*"asc"\s*\}/.test(selectBlock),
      "the single image fetched must still be the primary one (position asc)",
    );
    console.log("  ✅ PASS: 1. list query fetches only the primary image (take: 1, position asc)");
  }

  // 2. The detail query must NOT be capped — the gallery needs every image.
  {
    const detailStart = source.indexOf("async getProductBySlug");
    assert.ok(detailStart > -1, "getProductBySlug must exist");
    const detailBlock = source.slice(detailStart, source.indexOf("if (!record) return null;", detailStart));

    assert.ok(/images:\s*\{/.test(detailBlock), "detail query still selects images");
    assert.ok(
      !/take:\s*\d+/.test(detailBlock),
      "getProductBySlug must NOT cap its images — the product gallery renders all of them",
    );
    assert.ok(
      /orderBy:\s*\{\s*position:\s*"asc"\s*\}/.test(detailBlock),
      "gallery image order unchanged",
    );
    console.log("  ✅ PASS: 2. detail/gallery query still fetches every image (no take)");
  }

  // 3. The mapper is not the limiter: given many image rows it preserves them
  //    all, so the gallery path keeps working. Only the QUERY is narrowed.
  {
    const many = storefrontProductService.mapPrismaToProduct(
      recordWithImages([{ url: "/a-1.jpg" }, { url: "/a-2.jpg" }, { url: "/a-3.jpg" }]),
    );
    assert.deepStrictEqual(
      many.images,
      ["/a-1.jpg", "/a-2.jpg", "/a-3.jpg"],
      "mapper preserves every image row it is given",
    );
    console.log("  ✅ PASS: 3. mapper preserves all image rows (narrowing happens in the query only)");
  }

  // 4. A single image row still yields a usable images[0] for product cards.
  {
    const one = storefrontProductService.mapPrismaToProduct(recordWithImages([{ url: "/only-1.jpg" }]));
    assert.strictEqual(one.images[0], "/only-1.jpg", "images[0] is the primary image");
    assert.strictEqual(one.images.length, 1, "no phantom extra entries");
    console.log("  ✅ PASS: 4. single-row result yields the correct images[0]");
  }

  // 5. Products with NO image rows keep their generated-SVG fallback, so a
  //    card never renders an empty <img>.
  {
    const none = storefrontProductService.mapPrismaToProduct(recordWithImages([]));
    assert.ok(none.images.length > 0, "fallback artwork still produced");
    assert.strictEqual(
      none.images[0],
      "/products/image-test-product-1.svg",
      "fallback images[0] unchanged",
    );
    console.log("  ✅ PASS: 5. no-image products keep the SVG fallback");
  }

  // 6. Consumer contract: nothing in the storefront reads past images[0] from
  //    a list query. If that ever changes, take: 1 becomes unsafe.
  {
    const consumers = [
      "src/components/home/ProductCard.tsx",
      "src/components/search/SearchSuggestionList.tsx",
      "src/lib/cart/operations.ts",
    ];
    for (const relative of consumers) {
      const text = readFileSync(resolve(process.cwd(), relative), "utf8");
      const reads = text.match(/\.images\[\s*(\d+)\s*\]/g) ?? [];
      for (const read of reads) {
        assert.strictEqual(
          read.replace(/\s/g, ""),
          ".images[0]",
          `${relative} reads ${read} — list queries only fetch images[0]; ` +
            "either fetch more images for this path or use the detail query",
        );
      }
      assert.ok(
        !/\.images\.(map|slice|forEach)\b/.test(text),
        `${relative} must not iterate images from a list query`,
      );
    }
    console.log("  ✅ PASS: 6. every list-query image consumer reads only images[0]");
  }

  console.log("✅ ALL CATALOG IMAGE PAYLOAD TESTS PASSED!\n");
}

if (require.main === module) {
  runCatalogImagePayloadTests();
}
