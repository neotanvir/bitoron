import Hero from "@/components/home/Hero";
import FeatureStrip from "@/components/home/FeatureStrip";
import TopCategories from "@/components/home/TopCategories";
import PromoBanners from "@/components/home/PromoBanners";
import TrendingProducts from "@/components/home/TrendingProducts";
import StatsBanner from "@/components/home/StatsBanner";
import HowItWorks from "@/components/home/HowItWorks";
import Testimonials from "@/components/home/Testimonials";
import CtaBanner from "@/components/home/CtaBanner";
import TrustBadges from "@/components/home/TrustBadges";

export default function Home() {
  return (
    <>
      <Hero />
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
