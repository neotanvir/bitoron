import FeatureStrip from "@/components/home/FeatureStrip";
import TopCategories from "@/components/home/TopCategories";
import PromoBanners from "@/components/home/PromoBanners";
import TrendingProducts from "@/components/home/TrendingProducts";
import StatsBanner from "@/components/home/StatsBanner";
import HowItWorks from "@/components/home/HowItWorks";
import Testimonials from "@/components/home/Testimonials";
import CtaBanner from "@/components/home/CtaBanner";
import TrustBadges from "@/components/home/TrustBadges";

/**
 * The pre-existing homepage marketing sections, rendered unchanged after the
 * new hero + product rails. Kept in its own module so the homepage can load it
 * as a deferred chunk (see `app/page.tsx`), deferring the JS cost of the
 * heavier client sections until after first paint. No section is removed or
 * modified — only grouped for lazy loading.
 */
export default function BelowTheFold() {
  return (
    <>
      <FeatureStrip />
      <TopCategories />
      <PromoBanners />
      <TrendingProducts />
      <StatsBanner />
      <HowItWorks />
      <Testimonials />
      <CtaBanner />
      <TrustBadges />
    </>
  );
}
