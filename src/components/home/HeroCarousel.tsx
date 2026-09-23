"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  cloudinaryAvifSrcSet,
  cloudinaryDeliveryUrl,
  cloudinarySrcSet,
} from "@/lib/media/cloudinaryTransform";

/**
 * The viewport ranges the two carousels are shown at. These MUST stay in sync
 * with the `hidden sm:block` / `block sm:hidden` wrappers below — Tailwind's
 * `sm` breakpoint is 640px — because the LCP preload is scoped with the same
 * query so only the carousel that is actually visible fetches an image.
 */
const DESKTOP_MEDIA = "(min-width: 640px)";
const MOBILE_MEDIA = "(max-width: 639.98px)";

/**
 * Responsive candidates for each carousel. The mobile portrait slide renders
 * at ~358–390 CSS px (`calc(100vw - 32px)`), so 720px covers every phone up
 * to DPR 2 exactly; DPR ≥ 2.6 flagships display it at ~1.9x effective
 * density, which is visually indistinguishable for this photographic content
 * at hero scale. Capping at 720 (measured on the live hero: 53.9 KB WebP vs
 * 108.0 KB at 1080) halves the LCP image transfer; the upload itself is only
 * 1080px wide, so 1080 was the largest possible candidate anyway.
 *
 * `sizes` mirrors Hero.tsx's layout: Container gutters px-4 / sm:px-6 / lg:px-8
 * inside max-w-7xl (1280px), and from lg a 272px category sidebar + 16px gap.
 */
const MOBILE_HERO_WIDTHS = [480, 720] as const;
const MOBILE_HERO_SIZES = "calc(100vw - 32px)";
const DESKTOP_HERO_WIDTHS = [960, 1280, 1600] as const;
const DESKTOP_HERO_SIZES = "(min-width: 1280px) 928px, (min-width: 1024px) calc(100vw - 352px), calc(100vw - 48px)";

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

export interface HeroBanner {
  id: string;
  node: ReactNode;
}

interface HeroCarouselProps {
  banners?: HeroBanner[];
  slides?: HeroSlide[];
  intervalMs?: number;
}

export default function HeroCarousel({ banners, slides = [], intervalMs = 6000 }: HeroCarouselProps) {
  const useBanners = (banners?.length ?? 0) > 0;

  if (useBanners) {
    return <BannerCarousel banners={banners!} intervalMs={intervalMs} />;
  }

  const desktopSlides = slides.filter(
    (s) => s.enabled !== false && Boolean(s.desktopImageUrl?.trim() || s.image?.trim()),
  );
  const mobileSlides = slides.filter(
    (s) => s.enabled !== false && Boolean(s.mobileImageUrl?.trim()),
  );

  if (desktopSlides.length === 0 && mobileSlides.length === 0) {
    return null;
  }

  return (
    <>
      {desktopSlides.length > 0 && (
        <div className="hidden sm:block">
          <ImageCarousel slides={desktopSlides} isMobile={false} intervalMs={intervalMs} />
        </div>
      )}
      {mobileSlides.length > 0 && (
        <div className="block sm:hidden">
          <ImageCarousel slides={mobileSlides} isMobile={true} intervalMs={intervalMs} />
        </div>
      )}
    </>
  );
}

function ImageCarousel({
  slides,
  isMobile,
  intervalMs,
}: {
  slides: HeroSlide[];
  isMobile: boolean;
  intervalMs: number;
}) {
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const [deferredSlidesMounted, setDeferredSlidesMounted] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Slides after the first are visually hidden (opacity-0) but stacked in the
  // same in-viewport box, so `loading="lazy"` alone does NOT keep them off the
  // initial load — browsers still fetch in-viewport lazy images (at low
  // priority), where they compete with the LCP slide for bandwidth. They join
  // the DOM only after mount, so the first paint's bandwidth goes to the
  // first slide. Hydration runs this effect in the same commit, long before
  // autoplay (6s) or a manual swipe can reach a later slide.
  useEffect(() => {
    setDeferredSlidesMounted(true);
  }, []);

  const count = slides.length;

  const go = useCallback(
    (next: number) => setIndex(() => (next + count) % count),
    [count],
  );

  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!intervalMs || reducedMotion || paused || count <= 1) return;
    const id = window.setInterval(() => setIndex((current) => (current + 1) % count), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, reducedMotion, paused, count]);

  if (count === 0) return null;

  function handleTouchStart(event: React.TouchEvent) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const delta = event.changedTouches[0]?.clientX - touchStartX.current;
    if (Math.abs(delta) > 40) go(index + (delta < 0 ? 1 : -1));
    touchStartX.current = null;
  }

  const sourceUrl = (slide: HeroSlide) =>
    (isMobile ? slide.mobileImageUrl : slide.desktopImageUrl || slide.image) || "";

  /** Fallback delivery URL for one slide (browsers without srcset support). */
  const slideUrl = (slide: HeroSlide) =>
    cloudinaryDeliveryUrl(sourceUrl(slide), isMobile ? "hero-mobile" : "hero-desktop");

  /** Responsive candidates; undefined for local/SVG slides, which keep a plain src. */
  const slideSrcSet = (slide: HeroSlide) =>
    cloudinarySrcSet(sourceUrl(slide), isMobile ? MOBILE_HERO_WIDTHS : DESKTOP_HERO_WIDTHS);

  /**
   * AVIF candidates for the same widths. This account's `f_auto` never
   * negotiates AVIF (verified against real Chromium), so AVIF-capable
   * browsers — the large majority, especially on Android — need an explicit
   * `f_avif` source to get the ~45% smaller file. Safe only because the
   * `<picture>` below keeps a fully-negotiated WebP/f_auto path behind it.
   */
  const slideAvifSrcSet = (slide: HeroSlide) =>
    cloudinaryAvifSrcSet(sourceUrl(slide), isMobile ? MOBILE_HERO_WIDTHS : DESKTOP_HERO_WIDTHS);
  const heroSizes = isMobile ? MOBILE_HERO_SIZES : DESKTOP_HERO_SIZES;

  const firstSlideUrl = slideUrl(slides[0]);
  const firstSlideSrcSet = slideSrcSet(slides[0]);
  const firstSlideAvifSrcSet = slideAvifSrcSet(slides[0]);
  const firstSlideAvifUrl = firstSlideAvifSrcSet?.split(" ")[0];

  return (
    <div
      className="group relative overflow-hidden rounded-2xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Promotional offers"
    >
      {/* LCP preload for THIS carousel's first slide, scoped with the same
          media query as the wrapper that shows/hides it. Only the carousel
          the viewport actually matches issues a fetch, so a visitor no longer
          downloads both the desktop and the mobile hero. The <img> elements
          below are all `loading="lazy"`: the hidden carousel's images have no
          layout box and are never fetched, while the visible carousel's first
          slide is already in cache from this preload.

          The preload targets the AVIF candidate when one exists (every
          AVIF-capable browser fetches it via the matching <source type=
          "image/avif"> below), and carries type="image/avif" so WebP-only
          browsers skip it instead of downloading bytes they cannot use —
          their image still arrives through the negotiated fallback source.
          Must match the <picture> below exactly, or the browser preloads one
          candidate and then downloads a second one for the image itself. */}
      {firstSlideAvifSrcSet && firstSlideAvifUrl ? (
        <link
          rel="preload"
          as="image"
          type="image/avif"
          href={firstSlideAvifUrl}
          imageSrcSet={firstSlideAvifSrcSet}
          imageSizes={heroSizes}
          media={isMobile ? MOBILE_MEDIA : DESKTOP_MEDIA}
          fetchPriority="high"
        />
      ) : firstSlideUrl ? (
        <link
          rel="preload"
          as="image"
          href={firstSlideUrl}
          imageSrcSet={firstSlideSrcSet}
          imageSizes={firstSlideSrcSet ? heroSizes : undefined}
          media={isMobile ? MOBILE_MEDIA : DESKTOP_MEDIA}
          fetchPriority="high"
        />
      ) : null}

      <div
        className={
          isMobile
            ? "relative aspect-[9/10] w-full min-h-[300px]"
            : "relative aspect-[16/9] w-full min-h-[220px] sm:aspect-[21/9] sm:min-h-[300px]"
        }
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {slides.map((slide, i) => {
          const imageUrl = slideUrl(slide);
          const srcSet = slideSrcSet(slide);
          const avifSrcSet = slideAvifSrcSet(slide);
          const hasLink = Boolean(slide.href && slide.href.trim());
          const showImage = i === 0 || deferredSlidesMounted;

          const imageElement = showImage ? (
            // AVIF first where available (this account's f_auto never
            // negotiates it); the fully-negotiated f_auto source and img
            // behind it keep WebP/JPEG browsers — and non-<picture> agents —
            // working exactly as before.
            <picture>
              {avifSrcSet ? <source type="image/avif" srcSet={avifSrcSet} sizes={heroSizes} /> : null}
              {srcSet ? <source type="image/webp" srcSet={srcSet} sizes={heroSizes} /> : null}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                srcSet={srcSet}
                sizes={srcSet ? heroSizes : undefined}
                alt={slide.title || "Homepage Banner"}
                className="size-full object-cover"
                // Lazy on every slide, including the first. `eager` here used to
                // force BOTH the desktop and the mobile carousel to fetch their
                // first slide regardless of which one the viewport shows. The
                // media-scoped preload above restores high-priority loading for
                // the one first slide that is genuinely the LCP candidate.
                loading="lazy"
                fetchPriority={i === 0 ? "high" : "auto"}
              />
            </picture>
          ) : null;

          return (
            <div
              key={slide.id}
              aria-hidden={i !== index}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              className={`absolute inset-0 transition-opacity duration-500 ${
                i === index ? "opacity-100" : "pointer-events-none opacity-0"
              }`}
            >
              {showImage ? (
                hasLink ? (
                  <Link href={slide.href!.trim()} className="block size-full">
                    {imageElement}
                  </Link>
                ) : (
                  <div className="size-full">{imageElement}</div>
                )
              ) : null}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous slide"
            className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-ink-700 shadow-md transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:size-11"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next slide"
            className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-ink-700 shadow-md transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:size-11"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </>
      )}

      {count > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
          {slides.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === index}
              className={`h-2 rounded-full transition-all ${
                i === index ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BannerCarousel({
  banners,
  intervalMs,
}: {
  banners: HeroBanner[];
  intervalMs: number;
}) {
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = banners.length;

  const go = useCallback(
    (next: number) => setIndex(() => (next + count) % count),
    [count],
  );

  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!intervalMs || reducedMotion || paused || count <= 1) return;
    const id = window.setInterval(() => setIndex((current) => (current + 1) % count), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs, reducedMotion, paused, count]);

  if (count === 0) return null;

  function handleTouchStart(event: React.TouchEvent) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const delta = event.changedTouches[0]?.clientX - touchStartX.current;
    if (Math.abs(delta) > 40) go(index + (delta < 0 ? 1 : -1));
    touchStartX.current = null;
  }

  return (
    <div
      className="group relative overflow-hidden rounded-2xl"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Promotional offers"
    >
      <div
        className="relative aspect-[16/9] w-full min-h-[220px] sm:aspect-[21/9] sm:min-h-[300px]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {banners.map((banner, i) => (
          <div
            key={banner.id}
            aria-hidden={i !== index}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            className={`absolute inset-0 transition-opacity duration-500 ${
              i === index ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            {banner.node}
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous slide"
            className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-ink-700 shadow-md transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:size-11"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next slide"
            className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-ink-700 shadow-md transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:size-11"
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </button>
        </>
      )}

      {count > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
          {banners.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === index}
              className={`h-2 rounded-full transition-all ${
                i === index ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
