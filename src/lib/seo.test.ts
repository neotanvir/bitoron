import assert from "node:assert";
import { buildMetadata, rootMetadata } from "./seo";
import { DEFAULT_SEO_TRACKING_CONFIG, type SeoAndTrackingConfig } from "./seo/trackingSettings";

export function runSeoUnitTests() {
  console.log("=== SEO METADATA & TRACKING SETTINGS REGRESSION TESTS ===");

  // 1. Fallback default metadata when no options/config provided
  const meta = buildMetadata();
  assert.strictEqual(meta.title, "Bitoron.bd | Grow, Sell & Earn Without Inventory");
  assert.strictEqual(typeof meta.description === "string" && meta.description.includes("Start your online reselling business"), true);
  assert.strictEqual(meta.alternates?.canonical, "/");
  console.log("  ✅ PASS: 1. Default fallback metadata generation");

  // 2. Custom config overrides title, description, and structured verification tokens
  const customConfig: SeoAndTrackingConfig = {
    ...DEFAULT_SEO_TRACKING_CONFIG,
    siteTitle: "Custom E-Commerce Store",
    metaDescription: "Custom Store Description",
    metaKeywords: "kw1, kw2, kw3",
    canonicalUrl: "https://customdomain.com",
    googleSearchConsoleVerification: "g-token-123",
    bingWebmasterVerification: "bing-token-456",
    customVerificationName: "yandex-verification",
    customVerificationContent: "yandex-token-789",
  };

  const customMeta = rootMetadata(customConfig);
  assert.strictEqual(customMeta.title, "Custom E-Commerce Store");
  assert.strictEqual(customMeta.description, "Custom Store Description");
  assert.deepStrictEqual(customMeta.keywords, ["kw1", "kw2", "kw3"]);
  assert.strictEqual(customMeta.verification?.google, "g-token-123");
  assert.strictEqual(customMeta.verification?.other?.["msvalidate.01"], "bing-token-456");
  assert.strictEqual(customMeta.verification?.other?.["yandex-verification"], "yandex-token-789");
  console.log("  ✅ PASS: 2. Custom config overrides title, description, and structured verification tokens");

  // 3. Robots indexing control
  const noIndexConfig: SeoAndTrackingConfig = {
    ...DEFAULT_SEO_TRACKING_CONFIG,
    robotsIndexing: "noindex_nofollow",
  };
  const noIndexMeta = rootMetadata(noIndexConfig);
  if (typeof noIndexMeta.robots === "object" && noIndexMeta.robots !== null) {
    assert.strictEqual(noIndexMeta.robots.index, false);
    assert.strictEqual(noIndexMeta.robots.follow, false);
  } else {
    assert.fail("robots should be an object");
  }
  console.log("  ✅ PASS: 3. Robots indexing control (noindex_nofollow)");

  console.log("✅ ALL SEO METADATA & TRACKING TESTS PASSED!\n");
}
