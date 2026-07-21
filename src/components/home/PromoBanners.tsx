import Link from "next/link";
import Image from "next/image";
import Container from "@/components/ui/Container";

/**
 * Promotional banner strip. Artwork is generated into `public/banners/` by
 * `scripts/generate-demo-images.mjs`; each banner is a static demo asset.
 */
const banners = [
  {
    id: "electronics-sale",
    src: "/banners/electronics-sale.svg",
    alt: "Electronics Week — save up to 30% on audio, wearables and accessories",
    href: "/categories/electronics",
  },
  {
    id: "beauty-offer",
    src: "/banners/beauty-offer.svg",
    alt: "Beauty Picks — best-selling skincare and makeup, restocked weekly",
    href: "/categories/beauty-personal-care",
  },
];

export default function PromoBanners() {
  return (
    <section className="pb-2 pt-4" aria-label="Promotions">
      <Container>
        <ul className="grid gap-4 sm:grid-cols-2">
          {banners.map((banner) => (
            <li key={banner.id}>
              <Link
                href={banner.href}
                className="block overflow-hidden rounded-2xl transition-shadow duration-200 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              >
                <Image
                  src={banner.src}
                  alt={banner.alt}
                  width={800}
                  height={300}
                  unoptimized
                  className="h-auto w-full"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
