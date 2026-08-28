import Link from "next/link";
import Image from "next/image";
import Container from "@/components/ui/Container";

import { getPromoBannersConfig } from "@/lib/homepage/cmsSettings";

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

            const imageContent = (
              <>
                {/* Desktop Banner Image */}
                <Image
                  src={banner.desktopImageUrl}
                  alt={banner.title || "Promotional banner"}
                  width={1920}
                  height={800}
                  unoptimized
                  className={`h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.01] ${
                    hasMobile ? "hidden sm:block" : "block"
                  }`}
                />
                {/* Mobile Banner Image */}
                {hasMobile && (
                  <Image
                    src={banner.mobileImageUrl!}
                    alt={banner.title || "Promotional banner"}
                    width={1080}
                    height={1200}
                    unoptimized
                    className="block h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.01] sm:hidden"
                  />
                )}
              </>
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
