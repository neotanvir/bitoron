"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  heroSizes,
  heroSlideSrcSet,
  heroSlideUrl,
  type HeroSlide,
} from "@/components/home/heroImage";

export type { HeroSlide };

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
  const [laterSlidesReady, setLaterSlidesReady] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = slides.length;

  const go = useCallback(
    (next: number) => setIndex(() => (next + count) % count),
    [count],
  );

  /**
   * Slides after the first are stacked on top of it and only faded out, so
   * they occupy the viewport and the browser fetched every one of them while
   * the LCP hero was still downloading — on mobile ~106 KB competing for the
   * exact connection the LCP image needs. They mount once the page has
   * finished loading, or as soon as the carousel actually advances to them,
   * whichever comes first. The carousel behaves identically; their bytes just
   * leave the critical path.
   */
  useEffect(() => {
    if (document.readyState === "complete") {
      setLaterSlidesReady(true);
      return;
    }
    const onLoad = () => setLaterSlidesReady(true);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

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

  const slideUrl = (slide: HeroSlide) => heroSlideUrl(slide, isMobile);
  const slideSrcSet = (slide: HeroSlide) => heroSlideSrcSet(slide, isMobile);
  const sizes = heroSizes(isMobile);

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
          const hasLink = Boolean(slide.href && slide.href.trim());
          // The first slide is the LCP candidate and always renders. The rest
          // wait for the page to finish loading, unless the carousel has
          // already advanced to them.
          const renderImage = i === 0 || i === index || laterSlidesReady;

          const imageElement = renderImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              srcSet={srcSet}
              sizes={srcSet ? sizes : undefined}
              alt={slide.title || "Homepage Banner"}
              className="size-full object-cover"
              // Lazy on every slide, including the first. `eager` here used to
              // force BOTH the desktop and the mobile carousel to fetch their
              // first slide regardless of which one the viewport shows. The
              // media-scoped preload emitted by Hero.tsx restores
              // high-priority loading for the one slide that is genuinely the
              // LCP candidate.
              loading="lazy"
              fetchPriority={i === 0 ? "high" : "auto"}
            />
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
              {hasLink ? (
                <Link href={slide.href!.trim()} className="block size-full">
                  {imageElement}
                </Link>
              ) : (
                <div className="size-full">{imageElement}</div>
              )}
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
