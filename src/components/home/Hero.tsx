import Container from "@/components/ui/Container";
import CategorySidebar from "@/components/layout/CategorySidebar";
import HeroCarousel from "@/components/home/HeroCarousel";
import { DEFAULT_HOMEPAGE_HERO_SLIDE, getPromoBannersConfig } from "@/lib/homepage/cmsSettings";

/**
 * Homepage hero. Preserves the existing two-column layout — the Categories
 * Sidebar on the left and a promotional slider on the right. If the admin has
 * no active custom sliders, renders the professional default fallback banner.
 */
export default async function Hero() {
  const config = await getPromoBannersConfig();
  const cmsSlides = (config.banners || [])
    .filter((b) => b.enabled)
    .sort((a, b) => a.position - b.position);

  const slidesToRender = cmsSlides.length > 0 ? cmsSlides : [DEFAULT_HOMEPAGE_HERO_SLIDE];

  return (
    <section className="bg-gradient-to-b from-primary-50 via-primary-50 to-white pb-6 pt-6 sm:pt-8">
      <Container>
        <div className="grid gap-4 lg:grid-cols-[272px_1fr] lg:items-start">
          <CategorySidebar className="hidden lg:block" />
          <HeroCarousel slides={slidesToRender} />
        </div>
      </Container>
    </section>
  );
}
