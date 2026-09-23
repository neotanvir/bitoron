import assert from "node:assert";
import { cloudinaryAvifSrcSet, cloudinaryDeliveryUrl, cloudinarySrcSet } from "./cloudinaryTransform";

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

  // 2b. Hero / promo banner contexts (homepage image delivery fix).
  //     The hero and banners previously used the stored URL verbatim; they
  //     now go through this layer, so their widths must be distinct and
  //     mobile must never be served the desktop cap.
  {
    assert.ok(cloudinaryDeliveryUrl(RAW, "hero-desktop").includes("w_1600"), "hero desktop width 1600");
    assert.ok(cloudinaryDeliveryUrl(RAW, "hero-mobile").includes("w_720"), "hero mobile width 720");
    assert.ok(cloudinaryDeliveryUrl(RAW, "banner-desktop").includes("w_1280"), "banner desktop width 1280");
    assert.ok(cloudinaryDeliveryUrl(RAW, "banner-mobile").includes("w_1080"), "banner mobile width 1080");

    // f_auto/q_auto must apply to hero/banner sources too — that is the whole
    // point of routing them through the helper.
    for (const ctx of ["hero-desktop", "hero-mobile", "banner-desktop", "banner-mobile"] as const) {
      const out = cloudinaryDeliveryUrl(RAW, ctx);
      assert.ok(out.includes("f_auto"), `${ctx}: f_auto applied`);
      assert.ok(out.includes("q_auto"), `${ctx}: q_auto applied`);
      assert.ok(out.includes("c_limit"), `${ctx}: c_limit (no crop / no upscale)`);
      assert.ok(out.endsWith("/bitoron/media/nrcxbvedu512fg0uvwlp.jpg"), `${ctx}: public id untouched`);
    }
    console.log("  ✅ PASS: 2b. hero/banner widths (1600 / 720 / 1280 / 1080) + f_auto,q_auto,c_limit");
  }

  // 2c. Hero/banner fallbacks: the default hero slide and promo banners ship
  //     as local SVGs under public/, and admins may paste non-Cloudinary
  //     URLs. Those must survive the new contexts completely untouched.
  {
    const defaults = [
      "/banners/hero-default-desktop.svg",
      "/banners/hero-default-mobile.svg",
      "/banners/electronics-sale.svg",
      "/banners/beauty-offer.svg",
      "https://example.com/promo.png",
      "",
    ];
    for (const ctx of ["hero-desktop", "hero-mobile", "banner-desktop", "banner-mobile"] as const) {
      for (const url of defaults) {
        assert.strictEqual(cloudinaryDeliveryUrl(url, ctx), url, `${ctx}: ${url} untouched`);
      }
      const cloudinarySvg = "https://res.cloudinary.com/eumk1wwe/image/upload/v1/bitoron/banner.svg";
      assert.strictEqual(cloudinaryDeliveryUrl(cloudinarySvg, ctx), cloudinarySvg, `${ctx}: cloudinary svg untouched`);
    }
    console.log("  ✅ PASS: 2c. default SVG banners / non-Cloudinary / empty URLs untouched in hero+banner contexts");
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

  // 7. Responsive srcset: one width-limited derivative per candidate, same
  //    transformation as the single-URL path, public id untouched.
  {
    const set = cloudinarySrcSet(RAW, [480, 720, 1080]);
    assert.ok(set, "Cloudinary source yields a srcset");
    const parts = set.split(", ");
    assert.strictEqual(parts.length, 3, "one candidate per width");
    for (const [i, w] of [480, 720, 1080].entries()) {
      assert.ok(parts[i].includes(`/upload/f_auto,q_auto,c_limit,w_${w}/`), `candidate ${w} transformed`);
      assert.ok(parts[i].endsWith(` ${w}w`), `candidate ${w} has its w descriptor`);
      assert.ok(parts[i].includes("/v1787943184/bitoron/media/nrcxbvedu512fg0uvwlp.jpg"), "public id untouched");
    }
    console.log("  ✅ PASS: 7. srcset: one f_auto,q_auto,c_limit derivative per width, descriptors correct");
  }

  // 8. srcset is ONLY produced where cloudinaryDeliveryUrl would transform:
  //    local/SVG/other-host/fetch/already-transformed sources keep a plain src.
  {
    const untouched = [
      "/banners/hero-default-mobile.svg",
      "https://res.cloudinary.com/eumk1wwe/image/upload/v1/bitoron/banner.svg",
      "https://example.com/hero.jpg",
      "https://res.cloudinary.com/eumk1wwe/image/fetch/https://example.com/x.jpg",
      "https://res.cloudinary.com/eumk1wwe/image/upload/w_100,c_fill/v1/bitoron/x.jpg",
      "",
    ];
    for (const u of untouched) assert.strictEqual(cloudinarySrcSet(u, [480, 720]), undefined, JSON.stringify(u));
    assert.strictEqual(cloudinarySrcSet(undefined, [480]), undefined, "undefined source");
    assert.strictEqual(cloudinarySrcSet(RAW, []), undefined, "no widths");
    // The single-URL path is byte-for-byte what it was before srcset support.
    assert.strictEqual(
      cloudinaryDeliveryUrl(RAW, "hero-mobile"),
      "https://res.cloudinary.com/eumk1wwe/image/upload/f_auto,q_auto,c_limit,w_720/v1787943184/bitoron/media/nrcxbvedu512fg0uvwlp.jpg",
    );
    assert.strictEqual(cloudinaryDeliveryUrl("  /local.svg  ", "card"), "/local.svg", "trimming preserved");
    console.log("  ✅ PASS: 8. no srcset for sources the delivery layer leaves alone; single-URL path unchanged");
  }

  // 9. AVIF candidates: explicit f_avif codec with identical safety rules —
  //    same widths, same untouched-source behaviour, same descriptors.
  {
    const avif = cloudinaryAvifSrcSet(RAW, [480, 720]);
    assert.ok(avif && avif.includes("f_avif,q_auto,c_limit,w_480") && avif.includes("f_avif,q_auto,c_limit,w_720"), "f_avif candidates");
    assert.ok(!avif!.includes("f_auto"), "no f_auto in avif srcset");
    assert.strictEqual(cloudinaryAvifSrcSet("/banners/hero-default-mobile.svg", [480]), undefined, "local SVG untouched");
    assert.strictEqual(
      cloudinaryAvifSrcSet("https://res.cloudinary.com/eumk1wwe/image/upload/w_100,c_fill/v1/bitoron/x.jpg", [480]),
      undefined,
      "already-transformed URL untouched",
    );
    const auto = cloudinarySrcSet(RAW, [480, 720]);
    assert.ok(auto!.includes("f_auto,"), "default codec unchanged for existing callers");
    console.log("  ✅ PASS: 9. cloudinaryAvifSrcSet emits f_avif candidates with the same safety rules");
  }

  console.log("✅ ALL CLOUDINARY TRANSFORM TESTS PASSED!\n");
}

if (require.main === module) {
  runCloudinaryTransformTests();
}
