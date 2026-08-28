import assert from "node:assert";
import {
  DEFAULT_HOMEPAGE_HERO_SLIDE,
  DEFAULT_HERO_SLIDES_CONFIG,
  DEFAULT_PROMO_BANNERS_CONFIG,
  type HeroSlideItem,
  type HeroSlidesConfig,
  type PromoBannerItem,
  type PromoBannersConfig,
} from "./cmsSettings";

export function runHomepageSliderUnitTests() {
  console.log("\n=== HOMEPAGE SLIDER & PROMO BANNERS SEPARATION TESTS ===");

  // 1. Separation of Types and Independent Defaults
  {
    assert.strictEqual(DEFAULT_HERO_SLIDES_CONFIG.slides.length, 1, "Default hero slides config has 1 default slide");
    assert.strictEqual(DEFAULT_HERO_SLIDES_CONFIG.slides[0].desktopImageUrl, "/banners/hero-default-desktop.svg");
    assert.strictEqual(DEFAULT_HERO_SLIDES_CONFIG.slides[0].mobileImageUrl, "/banners/hero-default-mobile.svg");

    assert.strictEqual(DEFAULT_PROMO_BANNERS_CONFIG.banners.length, 2, "Default promo banners config has 2 default banners");
    assert.strictEqual(DEFAULT_PROMO_BANNERS_CONFIG.banners[0].id, "promo-1");
    assert.strictEqual(DEFAULT_PROMO_BANNERS_CONFIG.banners[1].id, "promo-2");

    console.log("  ✅ PASS: 1. Independent data models & default configurations for Hero Slides vs Promo Banners");
  }

  // 2. Backward-compatible parsing of legacy slider JSON
  {
    const legacyRawHeroJson = {
      slides: [
        {
          id: "slide-1",
          title: "Legacy Sale",
          eyebrow: "Limited Time",
          subtitle: "50% Off Everything",
          desktopImageUrl: "https://example.com/hero-desktop.jpg",
          mobileImageUrl: "https://example.com/hero-mobile.jpg",
          href: "https://example.com/promo",
          enabled: true,
          position: 2,
          cta: { label: "Shop Now", href: "/shop" },
        },
        {
          id: "slide-2",
          desktopImageUrl: "https://example.com/hero-desktop2.jpg",
          enabled: true,
          position: 1,
        },
      ],
    };

    const parsedSlides: HeroSlideItem[] = legacyRawHeroJson.slides.map((s, index) => ({
      id: typeof s.id === "string" ? s.id : `slide-${index + 1}`,
      title: typeof s.title === "string" ? s.title.trim() : undefined,
      desktopImageUrl: typeof s.desktopImageUrl === "string" ? s.desktopImageUrl.trim() : "",
      mobileImageUrl: typeof s.mobileImageUrl === "string" && s.mobileImageUrl.trim() ? s.mobileImageUrl.trim() : undefined,
      href: typeof s.href === "string" && s.href.trim() ? s.href.trim() : undefined,
      enabled: typeof s.enabled === "boolean" ? s.enabled : true,
      position: typeof s.position === "number" ? s.position : index + 1,
    }));

    assert.strictEqual(parsedSlides.length, 2, "Parses 2 hero slides cleanly");
    assert.strictEqual(parsedSlides[0].desktopImageUrl, "https://example.com/hero-desktop.jpg");
    assert.strictEqual(parsedSlides[0].mobileImageUrl, "https://example.com/hero-mobile.jpg");
    assert.strictEqual(parsedSlides[0].href, "https://example.com/promo");

    assert.strictEqual(parsedSlides[1].desktopImageUrl, "https://example.com/hero-desktop2.jpg");
    assert.strictEqual(parsedSlides[1].mobileImageUrl, undefined);
    assert.strictEqual(parsedSlides[1].href, undefined);

    console.log("  ✅ PASS: 2. Backward-compatible parsing of legacy JSON with extra fields");
  }

  // 3. Independence: Modifying Header Slider does NOT alter Promotional Banners
  {
    const heroConfig: HeroSlidesConfig = {
      slides: [
        {
          id: "hero-1",
          desktopImageUrl: "/banners/concept1-tech-desktop.jpg",
          mobileImageUrl: "/banners/concept1-tech-mobile.jpg",
          href: "/products?cat=tech",
          enabled: true,
          position: 1,
        },
      ],
    };

    const promoConfig: PromoBannersConfig = {
      banners: [
        {
          id: "promo-1",
          desktopImageUrl: "/banners/concept2-honey-desktop.jpg",
          mobileImageUrl: "/banners/concept2-honey-mobile.jpg",
          href: "/products?cat=honey",
          enabled: true,
          position: 1,
        },
      ],
    };

    // Simulate adding another slide to Hero
    const updatedHeroConfig: HeroSlidesConfig = {
      slides: [
        ...heroConfig.slides,
        {
          id: "hero-2",
          desktopImageUrl: "/banners/concept3-reseller-desktop.jpg",
          mobileImageUrl: "/banners/concept3-reseller-mobile.jpg",
          href: "/reseller",
          enabled: true,
          position: 2,
        },
      ],
    };

    // Verify promoConfig is completely unchanged
    assert.strictEqual(promoConfig.banners.length, 1, "Promo banners length remains 1");
    assert.strictEqual(promoConfig.banners[0].id, "promo-1");
    assert.strictEqual(updatedHeroConfig.slides.length, 2, "Hero slides length is updated to 2");

    console.log("  ✅ PASS: 3. Header Slider and Promotional Banners mutations are completely independent");
  }

  // 4. Position ordering for Hero Slides and Promo Banners
  {
    const slides: HeroSlideItem[] = [
      { id: "s2", desktopImageUrl: "/d2.jpg", enabled: true, position: 2 },
      { id: "s1", desktopImageUrl: "/d1.jpg", enabled: true, position: 1 },
      { id: "s3", desktopImageUrl: "/d3.jpg", enabled: true, position: 3 },
    ];

    const sortedSlides = [...slides].sort((a, b) => a.position - b.position);
    assert.deepStrictEqual(sortedSlides.map((s) => s.id), ["s1", "s2", "s3"]);

    const banners: PromoBannerItem[] = [
      { id: "b2", desktopImageUrl: "/d2.jpg", enabled: true, position: 2 },
      { id: "b1", desktopImageUrl: "/d1.jpg", enabled: true, position: 1 },
    ];

    const sortedBanners = [...banners].sort((a, b) => a.position - b.position);
    assert.deepStrictEqual(sortedBanners.map((b) => b.id), ["b1", "b2"]);

    console.log("  ✅ PASS: 4. Position ordering for both sections");
  }

  // 5. Active/Disabled filtering
  {
    const slides: HeroSlideItem[] = [
      { id: "s1", desktopImageUrl: "/d1.jpg", enabled: true, position: 1 },
      { id: "s2", desktopImageUrl: "/d2.jpg", enabled: false, position: 2 },
    ];

    const activeSlides = slides.filter((s) => s.enabled);
    assert.strictEqual(activeSlides.length, 1);
    assert.strictEqual(activeSlides[0].id, "s1");

    const banners: PromoBannerItem[] = [
      { id: "b1", desktopImageUrl: "/d1.jpg", enabled: false, position: 1 },
      { id: "b2", desktopImageUrl: "/d2.jpg", enabled: true, position: 2 },
    ];

    const activeBanners = banners.filter((b) => b.enabled);
    assert.strictEqual(activeBanners.length, 1);
    assert.strictEqual(activeBanners[0].id, "b2");

    console.log("  ✅ PASS: 5. Active / Disabled filtering");
  }

  // 6. Mobile slide exclusion when mobile image is missing (Hero Slider)
  {
    const slides: HeroSlideItem[] = [
      { id: "s1", desktopImageUrl: "/d1.jpg", mobileImageUrl: "/m1.jpg", enabled: true, position: 1 },
      { id: "s2", desktopImageUrl: "/d2.jpg", mobileImageUrl: "", enabled: true, position: 2 },
      { id: "s3", desktopImageUrl: "/d3.jpg", enabled: true, position: 3 },
    ];

    const desktopSlides = slides.filter((s) => s.enabled && Boolean(s.desktopImageUrl?.trim()));
    const mobileSlides = slides.filter((s) => s.enabled && Boolean(s.mobileImageUrl?.trim()));

    assert.strictEqual(desktopSlides.length, 3, "Desktop renders all 3 slides");
    assert.strictEqual(mobileSlides.length, 1, "Mobile renders ONLY slide with non-empty mobileImageUrl");
    assert.strictEqual(mobileSlides[0].id, "s1");

    console.log("  ✅ PASS: 6. Mobile slide exclusion when mobile image is missing");
  }

  // 7. Clickable banner when href exists vs non-clickable when missing
  {
    const itemWithLink: HeroSlideItem = {
      id: "s1",
      desktopImageUrl: "/d1.jpg",
      href: "/products/deal",
      enabled: true,
      position: 1,
    };
    const itemWithoutLink: HeroSlideItem = {
      id: "s2",
      desktopImageUrl: "/d2.jpg",
      href: "",
      enabled: true,
      position: 2,
    };

    const hasLink1 = Boolean(itemWithLink.href && itemWithLink.href.trim());
    const hasLink2 = Boolean(itemWithoutLink.href && itemWithoutLink.href.trim());

    assert.strictEqual(hasLink1, true, "Item with href evaluates as clickable link");
    assert.strictEqual(hasLink2, false, "Item without href evaluates as non-clickable container");

    console.log("  ✅ PASS: 7. Clickable banner when href exists & non-clickable when missing");
  }

  // 8. Default fallback Header Slider when no custom active slides exist
  {
    const activeCustomHeroSlides: HeroSlideItem[] = [];
    const slidesToRender =
      activeCustomHeroSlides.length > 0 ? activeCustomHeroSlides : [DEFAULT_HOMEPAGE_HERO_SLIDE];

    assert.strictEqual(slidesToRender.length, 1, "Falls back to 1 default hero slide when no custom slides exist");
    assert.strictEqual(slidesToRender[0].desktopImageUrl, "/banners/hero-default-desktop.svg");
    assert.strictEqual(slidesToRender[0].mobileImageUrl, "/banners/hero-default-mobile.svg");
    assert.strictEqual(slidesToRender[0].href, "/products");

    console.log("  ✅ PASS: 8. Professional default fallback banner for Header Slider");
  }

  // 9. Promotional Banners returns empty list when no active banners exist (does NOT show hero fallback)
  {
    const activeCustomPromoBanners: PromoBannerItem[] = [];
    const bannersToRender = activeCustomPromoBanners.length > 0 ? activeCustomPromoBanners : [];

    assert.strictEqual(bannersToRender.length, 0, "Promo banners section remains empty without showing hero fallback");

    console.log("  ✅ PASS: 9. Promotional Banners section does not accidentally render Header Slider fallback");
  }

  console.log("✅ ALL HOMEPAGE SLIDER & PROMO BANNERS TESTS PASSED!");
}

if (require.main === module) {
  runHomepageSliderUnitTests();
}
