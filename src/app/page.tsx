import dynamic from "next/dynamic";
import { Flame, Sparkles, Star, Crown } from "lucide-react";
import Container from "@/components/ui/Container";
import Hero from "@/components/home/Hero";
import TopCategories from "@/components/home/TopCategories";
import PromoBanners from "@/components/home/PromoBanners";
import ProductRail from "@/components/home/ProductRail";
import { getHomepageRailsData } from "@/data/homeRails";
import { tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { isResellerVisibleRole } from "@/lib/auth/resellerRoles";
import { getFeaturedCategoriesForHomepage } from "@/lib/homepage/featuredCategoriesSettings";
import {
  getHomepageSectionConfig,
  orderedGroupDefinitions,
} from "@/lib/homepage/sectionConfigSettings";

export const revalidate = 0;

const BelowTheFold = dynamic(() => import("@/components/home/BelowTheFold"));

export default async function Home() {
  const identity = await tryGetAuthenticatedUser();
  const viewerIsReseller = isResellerVisibleRole(identity?.roles ?? []);

  // Section config first — hidden sections skip their data fetching entirely.
  const sectionConfig = await getHomepageSectionConfig();
  const isEnabled = (id: string) => sectionConfig.sections[id]?.enabled !== false;

  // One shared catalog fetch for all four rails (instead of one per rail) —
  // only runs at all if some rail actually needs it; each rail below still
  // independently renders empty when its own section is disabled.
  const anyRailEnabled =
    isEnabled("sec_trending") ||
    isEnabled("sec_new_arrivals") ||
    isEnabled("sec_featured_products") ||
    isEnabled("sec_best_sellers");

  const [rails, featuredCategoriesData] = await Promise.all([
    anyRailEnabled ? getHomepageRailsData(viewerIsReseller) : null,
    isEnabled("sec_featured_categories") ? getFeaturedCategoriesForHomepage() : null,
  ]);

  const trending = isEnabled("sec_trending") ? (rails?.trending ?? []) : [];
  const newArrivals = isEnabled("sec_new_arrivals") ? (rails?.newArrivals ?? []) : [];
  const featured = isEnabled("sec_featured_products") ? (rails?.featured ?? []) : [];
  const bestSelling = isEnabled("sec_best_sellers") ? (rails?.bestSelling ?? []) : [];

  const titleOf = (id: string) => sectionConfig.sections[id]?.title;
  const subtitleOf = (id: string) => sectionConfig.sections[id]?.subtitle;

  return (
    <>
      {orderedGroupDefinitions(sectionConfig, "top").map((definition) => {
        if (!isEnabled(definition.id)) return null;
        if (definition.id === "sec_hero") {
          return <Hero key={definition.id} />;
        }
        if (definition.id === "sec_featured_categories") {
          if (!featuredCategoriesData) return null;
          return (
            <TopCategories
              key={definition.id}
              title={titleOf(definition.id) ?? featuredCategoriesData.title}
              categories={featuredCategoriesData.categories}
            />
          );
        }
        return null;
      })}

      {/* Product rails + promotional banners, ordered by the section config. */}
      <Container className="flex flex-col gap-12 py-12">
        {orderedGroupDefinitions(sectionConfig, "rails").map((definition) => {
          if (!isEnabled(definition.id)) return null;
          switch (definition.id) {
            case "sec_trending":
              return (
                <ProductRail
                  key={definition.id}
                  title={titleOf("sec_trending") ?? "Trending Products"}
                  icon={Flame}
                  subtitle={subtitleOf("sec_trending") ?? "What everyone is buying right now"}
                  accent="orange"
                  eagerCount={2}
                  products={trending}
                />
              );
            case "sec_new_arrivals":
              return (
                <ProductRail
                  key={definition.id}
                  title={titleOf("sec_new_arrivals") ?? "New Arrival"}
                  icon={Sparkles}
                  subtitle={subtitleOf("sec_new_arrivals") ?? "Fresh picks just added"}
                  accent="sky"
                  products={newArrivals}
                />
              );
            case "sec_featured_products":
              return (
                <ProductRail
                  key={definition.id}
                  title={titleOf("sec_featured_products") ?? "Featured Products"}
                  icon={Star}
                  subtitle={subtitleOf("sec_featured_products") ?? "Top-rated by our resellers"}
                  accent="violet"
                  products={featured}
                />
              );
            case "sec_promo_banners":
              return <PromoBanners key={definition.id} />;
            case "sec_best_sellers":
              return (
                <ProductRail
                  key={definition.id}
                  title={titleOf("sec_best_sellers") ?? "Best Selling"}
                  icon={Crown}
                  subtitle={subtitleOf("sec_best_sellers") ?? "Highest revenue movers"}
                  accent="emerald"
                  products={bestSelling}
                />
              );
            default:
              return null;
          }
        })}
      </Container>

      {/* Marketing sections, ordered by the section config — lazy chunk. */}
      <BelowTheFold sectionConfig={sectionConfig} />
    </>
  );
}
