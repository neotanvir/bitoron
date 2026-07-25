import FeatureStrip from "@/components/home/FeatureStrip";
import StatsBanner from "@/components/home/StatsBanner";
import HowItWorks from "@/components/home/HowItWorks";
import Testimonials from "@/components/home/Testimonials";
import CtaBanner from "@/components/home/CtaBanner";
import TrustBadges from "@/components/home/TrustBadges";

/**
 * The pre-existing homepage marketing sections, rendered after the hero, top
 * categories, product rails, and promotional banners. Kept in its own module
 * so the homepage can load it as a deferred chunk (see `app/page.tsx`),
 * deferring the JS cost of the heavier client sections until after first
 * paint. No section is removed — only grouped for lazy loading.
 *
 * (Top Categories and Promo Banners were promoted above the fold into
 * `app/page.tsx`; the standalone Trending scroller was de-duplicated since the
 * "Trending Products" rail now covers it.)
 */
export default function BelowTheFold() {
  return (
    <>
      <FeatureStrip />
      <StatsBanner />
      <HowItWorks />
      <Testimonials />
      <CtaBanner />
      <TrustBadges />
    </>
  );
}
