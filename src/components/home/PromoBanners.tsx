import Link from "next/link";
import Container from "@/components/ui/Container";

import { getPromoBannersConfig } from "@/lib/homepage/cmsSettings";
import { cloudinaryDeliveryUrl } from "@/lib/media/cloudinaryTransform";

/** Matches the `sm:` breakpoint the mobile/desktop banner variants swap at. */
const MOBILE_MEDIA = "(max-width: 639.98px)";

export default async function PromoBanners() {
  const config = await getPromoBannersConfig();
  const activeBanners = (config.banners || [])
    .filter((b) => b.enabled)
    .sort((a, b) => a.position - b.position);

  if (activeBanners.length === 0) return null;

  return (
    <section className="pb-2 pt-4" aria-label="Promotions">
      <Container>
        <ul className="grid gap-4 sm:grid-cols-2">
          {activeBanners.map((banner) => {
            const hasMobile = Boolean(banner.mobileImageUrl?.trim());
            const hasHref = Boolean(banner.href?.trim());

            /* One <picture> per banner instead of two CSS-hidden <img>s. The
               browser evaluates the <source> media query and fetches exactly
               ONE candidate, so the variant that isn't shown is never
               downloaded. `width`/`height` are carried on the <source> as well
               as the <img> so each variant reserves its own aspect ratio
               (they differ: 1920x800 desktop vs 1080x1200 mobile) and neither
               breakpoint gains layout shift. */
            const desktopSrc = cloudinaryDeliveryUrl(banner.desktopImageUrl, "banner-desktop");
            const mobileSrc = hasMobile
              ? cloudinaryDeliveryUrl(banner.mobileImageUrl!, "banner-mobile")
              : null;

            const imageContent = (
              <picture>
                {mobileSrc && (
                  <source media={MOBILE_MEDIA} srcSet={mobileSrc} width={1080} height={1200} />
                )}
                <img
                  src={desktopSrc}
                  alt={banner.title || "Promotional banner"}
                  width={1920}
                  height={800}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.01]"
                />
              </picture>
            );

            return (
              <li key={banner.id}>
                {hasHref ? (
                  <Link
                    href={banner.href!}
                    className="group block overflow-hidden rounded-2xl transition-shadow duration-200 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                  >
                    {imageContent}
                  </Link>
                ) : (
                  <div className="group block overflow-hidden rounded-2xl transition-shadow duration-200">
                    {imageContent}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
