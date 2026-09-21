import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Source guard for the homepage mobile LCP fix.
 *
 * The testimonials scroller overflows on mobile. With mandatory scroll-snap
 * AND `scroll-smooth`, the browser's initial snap alignment becomes an animated
 * scroll during first layout; Chrome treats that as a scroll and stops
 * recording Largest Contentful Paint before the first paint, so PageSpeed
 * reported "LCP: Error" for the mobile homepage. Snap without smooth (or
 * smooth without snap) is fine — only the combination breaks LCP. Asserting on
 * the source is enough: the regression is a single class token.
 */
export function runTestimonialsLcpGuardTests() {
  console.log("=== HOMEPAGE MOBILE LCP (TESTIMONIALS SCROLLER) GUARD TESTS ===");

  const source = readFileSync(resolve(process.cwd(), "src/components/home/Testimonials.tsx"), "utf8");
  const scroller = source.match(/id=\{scrollerId\}\s*className="([^"]*)"/);
  assert.ok(scroller, "testimonials scroller <ul> must still be found by id={scrollerId}");
  const classes = scroller[1].split(/\s+/);

  // 1. The combination that suppresses LCP must not return.
  {
    const snaps = classes.some((c) => /^snap-(x|y|both|mandatory|proximity)$/.test(c));
    assert.ok(
      !(snaps && classes.includes("scroll-smooth")),
      "Testimonials scroller must not combine scroll-snap with scroll-smooth — the animated " +
        "initial snap stops Chrome recording LCP, and the mobile homepage reports NO LCP",
    );
    console.log("  ✅ PASS: 1. scroller does not combine scroll-snap with scroll-smooth");
  }

  // 2. The swipe/snap UX is otherwise unchanged.
  {
    for (const c of ["snap-x", "snap-mandatory", "overflow-x-auto", "no-scrollbar"]) {
      assert.ok(classes.includes(c), `scroller keeps ${c}`);
    }
    console.log("  ✅ PASS: 2. snap-x / snap-mandatory / overflow-x-auto preserved");
  }

  // 3. Arrow-button scrolling stays smooth without the CSS class, because the
  //    controls request smooth behaviour explicitly.
  {
    const controls = readFileSync(resolve(process.cwd(), "src/components/home/TestimonialControls.tsx"), "utf8");
    assert.ok(
      /scrollBy\(\{[^}]*behavior:\s*"smooth"/.test(controls),
      "TestimonialControls must keep passing behavior: \"smooth\" to scrollBy",
    );
    console.log("  ✅ PASS: 3. arrow buttons still scroll smoothly (explicit behavior: smooth)");
  }

  console.log("✅ ALL HOMEPAGE MOBILE LCP GUARD TESTS PASSED!\n");
}

if (require.main === module) {
  runTestimonialsLcpGuardTests();
}
