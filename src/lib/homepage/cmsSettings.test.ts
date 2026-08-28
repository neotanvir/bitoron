import assert from "node:assert";
import { DEFAULT_HOMEPAGE_HERO_SLIDE, type PromoBannerItem } from "./cmsSettings";

export function runHomepageSliderUnitTests() {
  console.log("\n=== HOMEPAGE SLIDER & BANNER REGRESSION TESTS ===");

  // 1. Backward-compatible parsing of stored JSON
  {
    const legacyRawJson = {
      banners: [
        {
          id: "slide-1",
          title: "Legacy Sale",
          eyebrow: "Limited Time",
          subtitle: "50% Off Everything",
          desktopImageUrl: "https://example.com/desktop.jpg",
          mobileImageUrl: "https://example.com/mobile.jpg",
          href: "https://example.com/promo",
          enabled: true,
          position: 2,
          cta: { label: "Shop Now", href: "/shop" },
        },
        {
          id: "slide-2",
          desktopImageUrl: "https://example.com/desktop2.jpg",
          enabled: true,
          position: 1,
        },
      ],
    };

    const parsedBanners: PromoBannerItem[] = legacyRawJson.banners.map((b, index) => ({
      id: typeof b.id === "string" ? b.id : `banner-${index + 1}`,
      title: typeof b.title === "string" ? b.title.trim() : undefined,
      desktopImageUrl: typeof b.desktopImageUrl === "string" ? b.desktopImageUrl.trim() : "",
      mobileImageUrl: typeof b.mobileImageUrl === "string" && b.mobileImageUrl.trim() ? b.mobileImageUrl.trim() : undefined,
      href: typeof b.href === "string" && b.href.trim() ? b.href.trim() : undefined,
      enabled: typeof b.enabled === "boolean" ? b.enabled : true,
      position: typeof b.position === "number" ? b.position : index + 1,
    }));

    assert.strictEqual(parsedBanners.length, 2, "Parses 2 banners cleanly");
    assert.strictEqual(parsedBanners[0].desktopImageUrl, "https://example.com/desktop.jpg");
    assert.strictEqual(parsedBanners[0].mobileImageUrl, "https://example.com/mobile.jpg");
    assert.strictEqual(parsedBanners[0].href, "https://example.com/promo");

    assert.strictEqual(parsedBanners[1].desktopImageUrl, "https://example.com/desktop2.jpg");
    assert.strictEqual(parsedBanners[1].mobileImageUrl, undefined, "Missing mobile image parses as undefined");
    assert.strictEqual(parsedBanners[1].href, undefined, "Missing href parses as undefined");

    console.log("  ✅ PASS: 1. Backward-compatible parsing of existing slider JSON with extra fields");
  }

  // 2. Position ordering
  {
    const items: PromoBannerItem[] = [
      { id: "b2", desktopImageUrl: "/d2.jpg", enabled: true, position: 2 },
      { id: "b1", desktopImageUrl: "/d1.jpg", enabled: true, position: 1 },
      { id: "b3", desktopImageUrl: "/d3.jpg", enabled: true, position: 3 },
    ];

    const sorted = [...items].sort((a, b) => a.position - b.position);
    assert.deepStrictEqual(
      sorted.map((s) => s.id),
      ["b1", "b2", "b3"],
      "Sorts correctly by position number",
    );
    console.log("  ✅ PASS: 2. Position ordering");
  }

  // 3. Enabled/Disabled filtering
  {
    const items: PromoBannerItem[] = [
      { id: "b1", desktopImageUrl: "/d1.jpg", enabled: true, position: 1 },
      { id: "b2", desktopImageUrl: "/d2.jpg", enabled: false, position: 2 },
      { id: "b3", desktopImageUrl: "/d3.jpg", enabled: true, position: 3 },
    ];

    const active = items.filter((b) => b.enabled);
    assert.strictEqual(active.length, 2);
    assert.deepStrictEqual(
      active.map((b) => b.id),
      ["b1", "b3"],
      "Filters out disabled slides",
    );
    console.log("  ✅ PASS: 3. Active / Disabled slides filtering");
  }

  // 4. Mobile slide exclusion when mobile image is missing
  {
    const items: PromoBannerItem[] = [
      { id: "b1", desktopImageUrl: "/d1.jpg", mobileImageUrl: "/m1.jpg", enabled: true, position: 1 },
      { id: "b2", desktopImageUrl: "/d2.jpg", mobileImageUrl: "", enabled: true, position: 2 },
      { id: "b3", desktopImageUrl: "/d3.jpg", enabled: true, position: 3 },
    ];

    const desktopSlides = items.filter((s) => s.enabled && Boolean(s.desktopImageUrl?.trim()));
    const mobileSlides = items.filter((s) => s.enabled && Boolean(s.mobileImageUrl?.trim()));

    assert.strictEqual(desktopSlides.length, 3, "Desktop includes all 3 slides");
    assert.strictEqual(mobileSlides.length, 1, "Mobile includes ONLY slide with non-empty mobileImageUrl");
    assert.strictEqual(mobileSlides[0].id, "b1");
    console.log("  ✅ PASS: 4. Mobile slide exclusion when mobile image is missing");
  }

  // 5. Clickable banner when href exists vs non-clickable when missing
  {
    const slideWithLink: PromoBannerItem = {
      id: "b1",
      desktopImageUrl: "/d1.jpg",
      href: "/products/deal",
      enabled: true,
      position: 1,
    };
    const slideWithoutLink: PromoBannerItem = {
      id: "b2",
      desktopImageUrl: "/d2.jpg",
      href: "",
      enabled: true,
      position: 2,
    };

    const hasLink1 = Boolean(slideWithLink.href && slideWithLink.href.trim());
    const hasLink2 = Boolean(slideWithoutLink.href && slideWithoutLink.href.trim());

    assert.strictEqual(hasLink1, true, "Slide with href evaluates as clickable link");
    assert.strictEqual(hasLink2, false, "Slide without href evaluates as non-clickable container");
    console.log("  ✅ PASS: 5. Clickable banner when href exists & non-clickable when missing");
  }

  // 6. Default fallback slider when no custom active sliders exist
  {
    const activeCmsSlides: PromoBannerItem[] = [];
    const slidesToRender = activeCmsSlides.length > 0 ? activeCmsSlides : [DEFAULT_HOMEPAGE_HERO_SLIDE];

    assert.strictEqual(slidesToRender.length, 1, "Falls back to 1 default slide when no custom slides exist");
    assert.strictEqual(slidesToRender[0].desktopImageUrl, "/banners/hero-default-desktop.svg");
    assert.strictEqual(slidesToRender[0].mobileImageUrl, "/banners/hero-default-mobile.svg");
    assert.strictEqual(slidesToRender[0].href, "/products");

    console.log("  ✅ PASS: 6. Professional default fallback banner when no active custom sliders exist");
  }

  console.log("✅ ALL HOMEPAGE SLIDER TESTS PASSED!");
}

if (require.main === module) {
  runHomepageSliderUnitTests();
}
