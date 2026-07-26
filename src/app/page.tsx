import dynamic from "next/dynamic";
import { Flame, Sparkles, Star, Crown } from "lucide-react";
import Container from "@/components/ui/Container";
import Hero from "@/components/home/Hero";
import TopCategories from "@/components/home/TopCategories";
import PromoBanners from "@/components/home/PromoBanners";
import ProductRail from "@/components/home/ProductRail";
import {
  bestSellingRailProducts,
  featuredRailProducts,
  newArrivalRailProducts,
  trendingRailProducts,
} from "@/data/homeRails";

// Below-the-fold marketing content is split into a separately-loaded chunk so
// the hero + product rails paint first. It is still server-rendered (good for
// SEO) — `dynamic` here only defers the JS parse/execution cost of the heavier
// sections until after first paint.
const BelowTheFold = dynamic(() => import("@/components/home/BelowTheFold"));

export default function Home() {
  return (
    <>
      <Hero />

      {/* Top Categories — directly under the hero. */}
      <TopCategories />

      {/* Product rails + promotional banners. */}
      <Container className="flex flex-col gap-12 py-12">
        <ProductRail
          title="Trending Products"
          icon={Flame}
          subtitle="What everyone is buying right now"
          accent="orange"
          eagerCount={2}
          products={trendingRailProducts()}
        />
        <ProductRail
          title="New Arrival"
          icon={Sparkles}
          subtitle="Fresh picks just added"
          accent="sky"
          products={newArrivalRailProducts()}
        />
        <ProductRail
          title="Featured Products"
          icon={Star}
          subtitle="Top-rated by our resellers"
          accent="violet"
          products={featuredRailProducts()}
        />

        {/* Promotional banners (Electronics Week, Beauty Picks) — right before Best Selling. */}
        <PromoBanners />

        <ProductRail
          title="Best Selling"
          icon={Crown}
          subtitle="Highest revenue movers"
          accent="emerald"
          products={bestSellingRailProducts()}
        />
      </Container>

      {/* All pre-existing marketing sections, unchanged — lazy chunk. */}
      <BelowTheFold />
    </>
  );
}
