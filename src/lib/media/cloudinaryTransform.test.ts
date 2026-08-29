import assert from "node:assert";
import { cloudinaryDeliveryUrl } from "./cloudinaryTransform";

/**
 * Regression tests for the Cloudinary delivery transformation layer
 * (Performance Phase 1). The layer must rewrite ONLY https Cloudinary
 * delivery URLs that carry no transformations yet, never touch SVGs,
 * local paths, other hosts, or already-transformed URLs, and never
 * modify stored public ids (only insert a transformation segment).
 */
export function runCloudinaryTransformTests() {
  console.log("=== CLOUDINARY DELIVERY TRANSFORM TESTS ===");

  const RAW = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787943184/bitoron/media/nrcxbvedu512fg0uvwlp.jpg";

  // 1. Version-form Cloudinary URL gains context-specific transformation
  {
    const out = cloudinaryDeliveryUrl(RAW, "card");
    assert.strictEqual(
      out,
      "https://res.cloudinary.com/eumk1wwe/image/upload/f_auto,q_auto,c_limit,w_640/v1787943184/bitoron/media/nrcxbvedu512fg0uvwlp.jpg",
      "card: inserts f_auto,q_auto,c_limit,w_640 before the version segment",
    );
    assert.ok(out.endsWith("/bitoron/media/nrcxbvedu512fg0uvwlp.jpg"), "public id + extension unchanged");
    console.log("  ✅ PASS: 1. card context -> w_640 inserted before version, id untouched");
  }

  // 2. Context-aware widths (not one width everywhere)
  {
    assert.ok(cloudinaryDeliveryUrl(RAW, "gallery-thumb").includes("w_192"), "thumb width 192");
    assert.ok(cloudinaryDeliveryUrl(RAW, "gallery-main").includes("w_1200"), "main width 1200");
    assert.ok(cloudinaryDeliveryUrl(RAW, "gallery-lightbox").includes("w_1600"), "lightbox width 1600");
    console.log("  ✅ PASS: 2. context-aware widths (thumb 192 / main 1200 / lightbox 1600)");
  }

  // 3. Already-transformed URL is returned unchanged (no double-apply)
  {
    const pre = "https://res.cloudinary.com/eumk1wwe/image/upload/w_100,c_fill/v1/bitoron/x.jpg";
    assert.strictEqual(cloudinaryDeliveryUrl(pre, "card"), pre, "existing transformations preserved");
    console.log("  ✅ PASS: 3. existing transformations left untouched");
  }

  // 4. SVG sources pass through (Cloudinary or local)
  {
    const svg = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787943197/bitoron/media/ikix0eptanmlk3livktt.svg";
    assert.strictEqual(cloudinaryDeliveryUrl(svg, "card"), svg, "cloudinary svg untouched");
    const local = "/products/t900-ultra-smart-watch-1.svg";
    assert.strictEqual(cloudinaryDeliveryUrl(local, "card"), local, "local svg untouched");
    console.log("  ✅ PASS: 4. SVG behaviour preserved (cloudinary + local)");
  }

  // 5. Non-Cloudinary / local / odd inputs untouched
  {
    const cases = [
      "/products/argan-hair-oil-1.svg",
      "https://example.com/image.jpg",
      "https://res.cloudinary.com/eumk1wwe/image/fetch/https://example.com/x.jpg",
      "",
    ];
    for (const c of cases) assert.strictEqual(cloudinaryDeliveryUrl(c, "card"), c, JSON.stringify(c));
    assert.strictEqual(cloudinaryDeliveryUrl(undefined, "card"), "");
    console.log("  ✅ PASS: 5. local paths, other hosts, fetch URLs, empty inputs untouched");
  }

  // 6. c_limit semantics documented: never crops, never upscales (assert the flag)
  {
    assert.ok(cloudinaryDeliveryUrl(RAW, "card").includes("c_limit"), "c_limit present (aspect preserved, no crop)");
    console.log("  ✅ PASS: 6. c_limit (no crop / no upscale) applied");
  }

  console.log("✅ ALL CLOUDINARY TRANSFORM TESTS PASSED!\n");
}

if (require.main === module) {
  runCloudinaryTransformTests();
}
