import ReactDOM from "react-dom";
import Container from "@/components/ui/Container";
import CategorySidebar from "@/components/layout/CategorySidebar";
import HeroCarousel from "@/components/home/HeroCarousel";
import { heroPreloadDescriptor } from "@/components/home/heroImage";
import { DEFAULT_HOMEPAGE_HERO_SLIDE, getHeroSlidesConfig } from "@/lib/homepage/cmsSettings";

/**
 * Homepage hero. Preserves the existing two-column layout — the Categories
 * Sidebar on the left and a promotional slider on the right. If the admin has
 * no active custom sliders, renders the professional default fallback banner.
 */
export default async function Hero() {
  const config = await getHeroSlidesConfig();
  const cmsSlides = (config.slides || [])
    .filter((b) => b.enabled)
    .sort((a, b) => a.position - b.position);

  const slidesToRender = cmsSlides.length > 0 ? cmsSlides : [DEFAULT_HOMEPAGE_HERO_SLIDE];

  /**
   * LCP preload, emitted here rather than from inside the carousel.
   *
   * A `<link>` rendered inside the (deeply nested, client) carousel is hoisted
   * to the end of <head> — it landed after both stylesheets and every script
   * tag, so the browser discovered the LCP image only once ~140 KB of CSS and
   * JS were already queued ahead of it. `ReactDOM.preload` puts it in React's
   * resource bucket at the TOP of <head>, before those requests.
   *
   * One preload per carousel, each scoped with the same media query as the
   * wrapper that shows it, so a visitor still fetches only the hero their
   * viewport actually displays. The descriptors come from the same helpers the
   * <img> uses, so the preload cannot request a different candidate.
   */
  const firstDesktop = slidesToRender.find((s) => s.desktopImageUrl?.trim());
  const firstMobile = slidesToRender.find((s) => s.mobileImageUrl?.trim());
  for (const descriptor of [
    heroPreloadDescriptor(firstDesktop, false),
    heroPreloadDescriptor(firstMobile, true),
  ]) {
    if (!descriptor) continue;
    ReactDOM.preload(descriptor.href, {
      as: "image",
      fetchPriority: "high",
      media: descriptor.media,
      imageSrcSet: descriptor.imageSrcSet,
      imageSizes: descriptor.imageSizes,
    });
  }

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
