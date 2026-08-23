import assert from "node:assert";
import { getMediaUrl, getMediaUrls } from "./resolver";

/**
 * Unit regression tests for getMediaUrl and getMediaUrls fallback resolver.
 */
export function runMediaResolverUnitTests() {
  console.log("=== MEDIA URL RESOLVER REGRESSION TESTS ===");

  // 1. Precedence: mediaAsset.publicUrl Over Legacy url
  {
    const item = {
      url: "https://legacy.example.com/old.jpg",
      mediaAsset: { publicUrl: "https://cloudinary.com/new.jpg" },
    };
    const resolved = getMediaUrl(item);
    assert.strictEqual(resolved, "https://cloudinary.com/new.jpg", "mediaAsset.publicUrl takes precedence");
    console.log("  ✅ PASS: 1. mediaAsset.publicUrl takes precedence over legacy url");
  }

  // 2. Legacy url Fallback When mediaAsset Is Null/Undefined
  {
    const itemWithNullAsset = {
      url: "https://legacy.example.com/old.jpg",
      mediaAsset: null,
    };
    const itemWithNoAsset = {
      url: "https://legacy.example.com/old.jpg",
    };

    assert.strictEqual(getMediaUrl(itemWithNullAsset), "https://legacy.example.com/old.jpg", "Null mediaAsset falls back to legacy url");
    assert.strictEqual(getMediaUrl(itemWithNoAsset), "https://legacy.example.com/old.jpg", "Undefined mediaAsset falls back to legacy url");
    console.log("  ✅ PASS: 2. Legacy url fallback for existing product images");
  }

  // 3. Direct String Input
  {
    const stringUrl = "https://images.example.com/sample.png";
    assert.strictEqual(getMediaUrl(stringUrl), "https://images.example.com/sample.png", "String input returned verbatim");
    console.log("  ✅ PASS: 3. String URL returned verbatim");
  }

  // 4. Null, Undefined, and Empty Input Fallbacks
  {
    assert.strictEqual(getMediaUrl(null, "/placeholder.png"), "/placeholder.png", "null returns custom fallback");
    assert.strictEqual(getMediaUrl(undefined, "/placeholder.png"), "/placeholder.png", "undefined returns custom fallback");
    assert.strictEqual(getMediaUrl("", "/placeholder.png"), "/placeholder.png", "empty string returns fallback");
    assert.strictEqual(getMediaUrl({ url: null }, "/placeholder.png"), "/placeholder.png", "object with null url returns fallback");
    console.log("  ✅ PASS: 4. Null/undefined/empty inputs return fallback");
  }

  // 5. getMediaUrls Array Batch Resolution
  {
    const items = [
      { mediaAsset: { publicUrl: "https://cdn.com/1.jpg" } },
      { url: "https://legacy.com/2.jpg" },
      null,
      "https://string.com/3.jpg",
      "",
    ];
    const urls = getMediaUrls(items);
    assert.deepStrictEqual(urls, [
      "https://cdn.com/1.jpg",
      "https://legacy.com/2.jpg",
      "https://string.com/3.jpg",
    ]);
    console.log("  ✅ PASS: 5. getMediaUrls resolves array and filters out empty values");
  }

  console.log("✅ ALL MEDIA URL RESOLVER TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runMediaResolverUnitTests();
  } catch (err) {
    console.error("❌ MEDIA RESOLVER TEST FAILED:", err);
    process.exit(1);
  }
}
