import { cloudinaryDeliveryUrl, cloudinarySrcSet } from "@/lib/media/cloudinaryTransform";

export interface HeroSlide {
  id: string;
  desktopImageUrl?: string;
  mobileImageUrl?: string;
  href?: string;
  enabled?: boolean;
  position?: number;
  title?: string;
  image?: string;
}

/**
 * One source of truth for how the hero image is requested.
 *
 * Both the `<img>` in the carousel (a Client Component) and the LCP preload
 * (emitted from the Hero Server Component) build their URLs here, so the
 * preload can never request a different candidate than the image that ends up
 * rendering — which would download the hero twice.
 *
 * The viewport ranges MUST stay in sync with the `hidden sm:block` /
 * `block sm:hidden` wrappers in HeroCarousel: Tailwind's `sm` breakpoint is
 * 640px, and each preload is scoped to the carousel it belongs to so only the
 * one the viewport actually shows is fetched.
 */
export const DESKTOP_MEDIA = "(min-width: 640px)";
export const MOBILE_MEDIA = "(max-width: 639.98px)";

/**
 * Responsive candidates per carousel. The largest width in each list is the
 * single width the carousel served before responsive `srcset` existed, so
 * high-density screens keep exactly their previous sharpness while smaller
 * screens stop downloading pixels they cannot show.
 *
 * `sizes` mirrors Hero.tsx's layout: Container gutters px-4 / sm:px-6 / lg:px-8
 * inside max-w-7xl (1280px), and from lg a 272px category sidebar + 16px gap.
 */
export const MOBILE_HERO_WIDTHS = [480, 720, 1080] as const;
export const MOBILE_HERO_SIZES = "calc(100vw - 32px)";
export const DESKTOP_HERO_WIDTHS = [960, 1280, 1600] as const;
export const DESKTOP_HERO_SIZES =
  "(min-width: 1280px) 928px, (min-width: 1024px) calc(100vw - 352px), calc(100vw - 48px)";

/** The stored image this carousel shows for a slide. */
export function heroSourceUrl(slide: HeroSlide, isMobile: boolean): string {
  return (isMobile ? slide.mobileImageUrl : slide.desktopImageUrl || slide.image) || "";
}

/** Fallback delivery URL for one slide (browsers without `srcset` support). */
export function heroSlideUrl(slide: HeroSlide, isMobile: boolean): string {
  return cloudinaryDeliveryUrl(heroSourceUrl(slide, isMobile), isMobile ? "hero-mobile" : "hero-desktop");
}

/** Responsive candidates; undefined for local/SVG slides, which keep a plain `src`. */
export function heroSlideSrcSet(slide: HeroSlide, isMobile: boolean): string | undefined {
  return cloudinarySrcSet(
    heroSourceUrl(slide, isMobile),
    isMobile ? MOBILE_HERO_WIDTHS : DESKTOP_HERO_WIDTHS,
  );
}

export function heroSizes(isMobile: boolean): string {
  return isMobile ? MOBILE_HERO_SIZES : DESKTOP_HERO_SIZES;
}

export interface HeroPreloadDescriptor {
  href: string;
  imageSrcSet?: string;
  imageSizes?: string;
  media: string;
}

/**
 * Exactly what the LCP preload must request for one carousel's first slide —
 * identical by construction to the attributes `HeroCarousel` puts on the
 * matching `<img>`.
 */
export function heroPreloadDescriptor(
  slide: HeroSlide | undefined,
  isMobile: boolean,
): HeroPreloadDescriptor | null {
  if (!slide) return null;
  const href = heroSlideUrl(slide, isMobile);
  if (!href) return null;
  const imageSrcSet = heroSlideSrcSet(slide, isMobile);
  return {
    href,
    imageSrcSet,
    imageSizes: imageSrcSet ? heroSizes(isMobile) : undefined,
    media: isMobile ? MOBILE_MEDIA : DESKTOP_MEDIA,
  };
}
