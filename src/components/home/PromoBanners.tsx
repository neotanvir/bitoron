import Link from "next/link";
import Image from "next/image";
import Container from "@/components/ui/Container";

import { getPromoBannersConfig } from "@/lib/homepage/cmsSettings";

export default async function PromoBanners() {
  const config = await getPromoBannersConfig();
  const activeBanners = config.banners
    .filter((b) => b.enabled)
    .sort((a, b) => a.position - b.position);

  if (activeBanners.length === 0) return null;

  return (
    <section className="pb-2 pt-4" aria-label="Promotions">
      <Container>
        <ul className="grid gap-4 sm:grid-cols-2">
          {activeBanners.map((banner) => {
            const desktopSrc = banner.desktopImageUrl || "/banners/electronics-sale.svg";
            const mobileSrc = banner.mobileImageUrl || desktopSrc;
            return (
              <li key={banner.id}>
                <Link
                  href={banner.href || "/products"}
                  className="group block overflow-hidden rounded-2xl transition-shadow duration-200 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                >
                  {/* Desktop Banner Image */}
                  <Image
                    src={desktopSrc}
                    alt={banner.title || "Promotional banner"}
                    width={800}
                    height={300}
                    unoptimized
                    className="hidden h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.01] sm:block"
                  />
                  {/* Mobile Banner Image */}
                  <Image
                    src={mobileSrc}
                    alt={banner.title || "Promotional banner"}
                    width={800}
                    height={600}
                    unoptimized
                    className="block h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.01] sm:hidden"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
