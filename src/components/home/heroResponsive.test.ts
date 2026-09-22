import assert from "node:assert";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { heroPreloadDescriptor, heroSlideSrcSet, heroSlideUrl } from "./heroImage";

/**
 * Hero responsive-image contract (mobile LCP).
 *
 * The homepage LCP element is the visible carousel's first hero slide. Three
 * properties keep it fast, and each is pinned below:
 *
 *  1. Responsive candidates, so a 412px phone at DPR 1.75 stops downloading a
 *     1080px image.
 *  2. The LCP preload — emitted by the Hero Server Component so it lands at the
 *     top of <head>, ahead of the stylesheets and script tags — must request
 *     EXACTLY the candidate the <img> will pick. If the two drift, the browser
 *     preloads one file and then downloads another.
 *  3. Only the FIRST slide is server-rendered. The rest are stacked on top of
 *     it and merely faded out, so shipping them in the initial HTML made the
 *     browser fetch ~106 KB of invisible imagery while the LCP hero was still
 *     downloading. They mount after the load event.
 *
 * Rendered server-side with production-shaped Cloudinary URLs, so the test
 * asserts on the real markup the page ships.
 */

const MOBILE = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787948440/bitoron/media/aclabfu6gp5xyb1gyhaa.jpg";
const DESKTOP = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787943182/bitoron/media/hlqbvliqgx4hh10zwdsc.jpg";
const MOBILE_2 = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787948336/bitoron/media/chapxpqtw0lakay6vuio.jpg";
const DESKTOP_2 = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787943187/bitoron/media/i5jljeciiidj7eogdlsd.jpg";

type Attrs = Record<string, string>;
function tags(html: string, name: "link" | "img"): Attrs[] {
  return [...html.matchAll(new RegExp(`<${name}\\s([^>]*?)/?>`, "g"))].map((m) =>
    Object.fromEntries([...m[1].matchAll(/([a-zA-Z-]+)="([^"]*)"/g)].map((a) => [a[1].toLowerCase(), a[2]])),
  );
}

async function render(slides: object[]): Promise<string> {
  // The component is compiled with the classic JSX runtime under tsx.
  (globalThis as unknown as { React: typeof React }).React = React;
  const { default: HeroCarousel } = await import("./HeroCarousel");
  return renderToStaticMarkup(React.createElement(HeroCarousel, { slides } as never));
}

export async function runHeroResponsiveTests() {
  console.log("=== HERO RESPONSIVE IMAGE (MOBILE LCP) TESTS ===");

  const slide1 = { id: "s1", desktopImageUrl: DESKTOP, mobileImageUrl: MOBILE, enabled: true, position: 1 };
  const slide2 = { id: "s2", desktopImageUrl: DESKTOP_2, mobileImageUrl: MOBILE_2, enabled: true, position: 2 };
  const html = await render([slide1, slide2]);
  const imgs = tags(html, "img");
  const mobileImgs = imgs.filter((i) => i.src.includes("aclabfu6gp5xyb1gyhaa"));
  const desktopImgs = imgs.filter((i) => i.src.includes("hlqbvliqgx4hh10zwdsc"));

  // 1. Candidate widths: capped at the previous single width per breakpoint, so
  //    high-density screens keep exactly their previous sharpness.
  {
    assert.strictEqual(mobileImgs.length, 1, "mobile carousel ships its first slide");
    assert.strictEqual(desktopImgs.length, 1, "desktop carousel ships its first slide");
    const widths = (s: string) => s.split(", ").map((c) => Number(c.split(" ")[1].replace("w", "")));
    assert.deepStrictEqual(widths(mobileImgs[0].srcset), [480, 720, 1080], "mobile candidates");
    assert.deepStrictEqual(widths(desktopImgs[0].srcset), [960, 1280, 1600], "desktop candidates");
    assert.ok(mobileImgs[0].src.includes("w_1080"), "mobile fallback src = previous width");
    assert.ok(desktopImgs[0].src.includes("w_1600"), "desktop fallback src = previous width");
    console.log("  ✅ PASS: 1. srcset candidates capped at the previous widths (1080 mobile / 1600 desktop)");
  }

  // 2. sizes mirror Hero.tsx's layout.
  {
    assert.strictEqual(mobileImgs[0].sizes, "calc(100vw - 32px)");
    assert.strictEqual(
      desktopImgs[0].sizes,
      "(min-width: 1280px) 928px, (min-width: 1024px) calc(100vw - 352px), calc(100vw - 48px)",
    );
    console.log("  ✅ PASS: 2. sizes match the hero's rendered width per breakpoint");
  }

  // 3. THE critical invariant: the preload Hero.tsx emits requests exactly what
  //    the <img> picks. Both are built from the same helpers, and this asserts
  //    the rendered markup against the descriptor that feeds ReactDOM.preload.
  {
    const mobileDescriptor = heroPreloadDescriptor(slide1, true)!;
    const desktopDescriptor = heroPreloadDescriptor(slide1, false)!;
    assert.ok(mobileDescriptor && desktopDescriptor, "a descriptor per carousel");
    assert.strictEqual(mobileDescriptor.imageSrcSet, mobileImgs[0].srcset, "mobile preload srcset == img srcset");
    assert.strictEqual(mobileDescriptor.imageSizes, mobileImgs[0].sizes, "mobile preload sizes == img sizes");
    assert.strictEqual(mobileDescriptor.href, mobileImgs[0].src, "mobile preload href == img src");
    assert.strictEqual(desktopDescriptor.imageSrcSet, desktopImgs[0].srcset, "desktop preload srcset == img srcset");
    assert.strictEqual(desktopDescriptor.imageSizes, desktopImgs[0].sizes, "desktop preload sizes == img sizes");
    assert.strictEqual(desktopDescriptor.href, desktopImgs[0].src, "desktop preload href == img src");
    assert.strictEqual(mobileDescriptor.media, "(max-width: 639.98px)", "mobile preload is media-scoped");
    assert.strictEqual(desktopDescriptor.media, "(min-width: 640px)", "desktop preload is media-scoped");
    console.log("  ✅ PASS: 3. preload descriptor == rendered img (no double download), media-scoped");
  }

  // 4. Only the first slide ships in the initial HTML; the carousel still keeps
  //    a slide container for every slide, and the first stays high priority.
  {
    assert.strictEqual(imgs.length, 2, "exactly one img per carousel in the initial HTML");
    assert.ok(!html.includes("chapxpqtw0lakay6vuio"), "later mobile slide is not in the initial HTML");
    assert.ok(!html.includes("i5jljeciiidj7eogdlsd"), "later desktop slide is not in the initial HTML");
    assert.strictEqual(mobileImgs[0].fetchpriority, "high", "first mobile slide keeps fetchpriority=high");
    assert.strictEqual(desktopImgs[0].fetchpriority, "high", "first desktop slide keeps fetchpriority=high");
    assert.strictEqual((html.match(/aria-roledescription="slide"/g) || []).length, 4, "all slide containers render");
    console.log("  ✅ PASS: 4. only the first slide ships; later slides mount after load");
  }

  // 5. No stray <link rel=preload> remains in the carousel markup — the preload
  //    now comes from the Server Component, at the top of <head>.
  {
    const preloadLinks = tags(html, "link").filter((l) => l.rel === "preload");
    assert.strictEqual(preloadLinks.length, 0, "carousel emits no preload link of its own");
    console.log("  ✅ PASS: 5. carousel emits no late <link> preload (Hero.tsx owns it)");
  }

  // 6. Local / SVG slides (the built-in default) keep a plain src — no srcset,
  //    and no preload descriptor promises a candidate that does not exist.
  {
    const localSlide = {
      id: "d",
      desktopImageUrl: "/banners/hero-default-desktop.svg",
      mobileImageUrl: "/banners/hero-default-mobile.svg",
      enabled: true,
      position: 1,
    };
    const local = await render([localSlide]);
    for (const img of tags(local, "img")) {
      assert.ok(!("srcset" in img) && !("sizes" in img), `no srcset on ${img.src}`);
    }
    const descriptor = heroPreloadDescriptor(localSlide, true)!;
    assert.strictEqual(descriptor.imageSrcSet, undefined, "no srcset promised for an SVG slide");
    assert.strictEqual(descriptor.imageSizes, undefined, "no sizes promised for an SVG slide");
    assert.strictEqual(descriptor.href, "/banners/hero-default-mobile.svg", "SVG served untouched");
    console.log("  ✅ PASS: 6. local/SVG slides render exactly as before (plain src, no srcset)");
  }

  // 7. The helpers the preload and the <img> share agree for every slide.
  {
    for (const slide of [slide1, slide2]) {
      for (const isMobile of [true, false]) {
        const descriptor = heroPreloadDescriptor(slide, isMobile)!;
        assert.strictEqual(descriptor.href, heroSlideUrl(slide, isMobile), "href from the shared helper");
        assert.strictEqual(descriptor.imageSrcSet, heroSlideSrcSet(slide, isMobile), "srcset from the shared helper");
      }
    }
    console.log("  ✅ PASS: 7. preload descriptor is built from the same helpers as the img");
  }

  console.log("✅ ALL HERO RESPONSIVE IMAGE TESTS PASSED!\n");
}

if (require.main === module) {
  runHeroResponsiveTests();
}
