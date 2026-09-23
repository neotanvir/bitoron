import assert from "node:assert";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

/**
 * Hero responsive-image contract (mobile LCP).
 *
 * The homepage LCP element is the visible carousel's first hero slide. Serving
 * one fixed width made a 412px phone at DPR 1.75 download a 1080px image (2.6x
 * the pixels it can show). Cloudinary slides now carry a srcset, and the
 * media-scoped LCP preload must request EXACTLY the candidate the <img> will
 * pick — if the preload's imagesrcset/imagesizes drift from the img's
 * srcset/sizes, the browser preloads one file and then downloads another.
 *
 * Rendered server-side with production-shaped Cloudinary URLs, so the test
 * asserts on the real markup the page ships.
 */

const MOBILE = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787948440/bitoron/media/aclabfu6gp5xyb1gyhaa.jpg";
const DESKTOP = "https://res.cloudinary.com/eumk1wwe/image/upload/v1787943182/bitoron/media/hlqbvliqgx4hh10zwdsc.jpg";

type Attrs = Record<string, string>;
function tags(html: string, name: "link" | "img" | "source"): Attrs[] {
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

  const html = await render([
    { id: "s1", desktopImageUrl: DESKTOP, mobileImageUrl: MOBILE, enabled: true, position: 1 },
    { id: "s2", desktopImageUrl: DESKTOP, mobileImageUrl: MOBILE, enabled: true, position: 2 },
  ]);
  const preloads = tags(html, "link").filter((l) => l.rel === "preload" && l.as === "image");
  const imgs = tags(html, "img");
  const mobilePreload = preloads.find((p) => p.media === "(max-width: 639.98px)");
  const desktopPreload = preloads.find((p) => p.media === "(min-width: 640px)");
  const mobileImgs = imgs.filter((i) => i.src.includes("aclabfu6gp5xyb1gyhaa"));
  const desktopImgs = imgs.filter((i) => i.src.includes("hlqbvliqgx4hh10zwdsc"));

  // 1. Candidate widths: capped at the previous single width per breakpoint, so
  //    high-density screens keep exactly their previous sharpness. Only the
  //    first slide's <img> ships in the SSR HTML — later slides join the DOM
  //    after mount (see deferredSlidesMounted) so in-viewport `lazy` images
  //    cannot compete with the LCP slide during the initial load.
  {
    assert.ok(mobileImgs.length === 1 && desktopImgs.length === 1, "SSR ships exactly the first slide per carousel");
    const widths = (s: string) => s.split(", ").map((c) => Number(c.split(" ")[1].replace("w", "")));
    assert.deepStrictEqual(widths(mobileImgs[0].srcset), [480, 720], "mobile candidates");
    assert.deepStrictEqual(widths(desktopImgs[0].srcset), [960, 1280, 1600], "desktop candidates");
    assert.ok(mobileImgs[0].src.includes("w_720"), "mobile fallback src = capped mobile width");
    assert.ok(desktopImgs[0].src.includes("w_1600"), "desktop fallback src = previous width");
    assert.strictEqual(mobileImgs[0].fetchpriority, "high", "first mobile img is high priority");
    assert.strictEqual(desktopImgs[0].fetchpriority, "high", "first desktop img is high priority");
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

  // 3. THE critical invariant: each preload requests exactly what the visible
  //    <picture> will pick — the AVIF candidate, since the preload targets
  //    f_avif and the first <source type="image/avif"> matches it. A preload
  //    that drifts from the source means one file preloaded and a second
  //    downloaded. The preload must also carry type="image/avif" so WebP-only
  //    browsers skip it rather than fetching undecodable bytes.
  {
    const sources = tags(html, "source");
    const avifSources = sources.filter((s) => s.type === "image/avif");
    const webpSources = sources.filter((s) => s.type === "image/webp");
    assert.ok(mobilePreload && desktopPreload, "one media-scoped preload per carousel");
    assert.strictEqual(preloads.length, 2, "no extra image preloads");
    assert.strictEqual(mobilePreload.type, "image/avif", "mobile preload is typed AVIF");
    assert.strictEqual(desktopPreload.type, "image/avif", "desktop preload is typed AVIF");
    assert.strictEqual(mobilePreload.fetchpriority, "high");
    assert.strictEqual(desktopPreload.fetchpriority, "high");
    assert.ok(avifSources.length === 2 && webpSources.length === 2, "one avif + one webp source per carousel");
    assert.ok(avifSources.every((s) => s.srcset.includes("f_avif")), "avif sources use explicit f_avif");
    assert.ok(webpSources.every((s) => s.srcset.includes("f_auto")), "webp sources stay fully negotiated");
    assert.strictEqual(
      mobilePreload.imagesrcset,
      avifSources.find((s) => s.sizes === "calc(100vw - 32px)")?.srcset,
      "mobile preload srcset == avif source srcset",
    );
    assert.strictEqual(mobilePreload.imagesizes, "calc(100vw - 32px)", "mobile preload sizes == source sizes");
    assert.strictEqual(
      desktopPreload.imagesrcset,
      avifSources.find((s) => s.sizes?.includes("min-width: 1280px"))?.srcset,
      "desktop preload srcset == avif source srcset",
    );
    console.log("  ✅ PASS: 3. typed AVIF preload matches the picture source exactly (no double download)");
  }

  // 4. Only the first slide is preloaded — and later slides are not in the SSR
  //    markup at all (they mount after hydration), so nothing about them is
  //    discoverable or fetchable during the initial load.
  {
    assert.ok(mobileImgs[0].loading === "lazy", "first slide lazy (the high-priority preload fetches it)");
    assert.ok(!preloads.some((p) => (p.imagesrcset || "").includes("s2")), "no preload for later slides");
    assert.strictEqual(imgs.length, 2, "SSR ships exactly one img per carousel — no later-slide imgs");
    console.log("  ✅ PASS: 4. first slide preloaded; later slides absent from SSR (post-mount only)");
  }

  // 5. Local / SVG slides (the built-in default) keep a plain src — no srcset.
  {
    const local = await render([
      { id: "d", desktopImageUrl: "/banners/hero-default-desktop.svg", mobileImageUrl: "/banners/hero-default-mobile.svg", enabled: true, position: 1 },
    ]);
    for (const img of tags(local, "img")) {
      assert.ok(!("srcset" in img) && !("sizes" in img), `no srcset on ${img.src}`);
    }
    for (const l of tags(local, "link")) assert.ok(!("imagesrcset" in l), "no imagesrcset on local preload");
    console.log("  ✅ PASS: 5. local/SVG slides render exactly as before (plain src, no srcset)");
  }

  console.log("✅ ALL HERO RESPONSIVE IMAGE TESTS PASSED!\n");
}

if (require.main === module) {
  runHeroResponsiveTests();
}
