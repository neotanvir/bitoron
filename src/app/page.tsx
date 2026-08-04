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

export const revalidate = 0;

const BelowTheFold = dynamic(() => import("@/components/home/BelowTheFold"));

export default async function Home() {
  const [trending, newArrivals, featured, bestSelling] = await Promise.all([
    trendingRailProducts(),
    newArrivalRailProducts(),
    featuredRailProducts(),
    bestSellingRailProducts(),
  ]);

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
          products={trending}
        />
        <ProductRail
          title="New Arrival"
          icon={Sparkles}
          subtitle="Fresh picks just added"
          accent="sky"
          products={newArrivals}
        />
        <ProductRail
          title="Featured Products"
          icon={Star}
          subtitle="Top-rated by our resellers"
          accent="violet"
          products={featured}
        />

        {/* Promotional banners (Electronics Week, Beauty Picks) — right before Best Selling. */}
        <PromoBanners />

        <ProductRail
          title="Best Selling"
          icon={Crown}
          subtitle="Highest revenue movers"
          accent="emerald"
          products={bestSelling}
        />
      </Container>

      {/* All pre-existing marketing sections, unchanged — lazy chunk. */}
      <BelowTheFold />
    </>
  );
}
