"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * A promotional slide for the homepage hero carousel. The shape is admin-
 * friendly: a future CMS-managed banner list maps directly onto `HeroSlide[]`
 * (with an `image` URL + overlay copy). Today the four premium banners are
 * richly designed React nodes passed via `banners`; the `HeroSlide` type is
 * kept for the future image-backed flow.
 */
export interface HeroSlide {
  id: string;
  image?: string;
  tone: "orange" | "rose" | "sky" | "emerald" | "violet";
  eyebrow?: string;
  title: string;
  subtitle?: string;
  cta?: { label: string; href: string };
}

/** A designed banner rendered as a slide. `id` drives dots/keys. */
export interface HeroBanner {
  id: string;
  node: ReactNode;
}

interface HeroCarouselProps {
  /** Designed banner slides (today's premium banners). */
  banners?: HeroBanner[];
  /** Legacy/future image-backed slides. Ignored when `banners` is provided. */
  slides?: HeroSlide[];
  /** Autoplay interval in ms. 0 disables autoplay. */
  intervalMs?: number;
}

/**
 * Large responsive hero carousel. Arrows + pagination dots, keyboard support,
 * autoplay (paused under `prefers-reduced-motion` and on hover/focus), touch
 * swipe, and ARIA carousel roles. Renders either designed `banners` (today) or
 * legacy image `slides` (future admin images).
 */
export default function HeroCarousel({ banners, slides = [], intervalMs = 6000 }: HeroCarouselProps) {
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const useBanners = (banners?.length ?? 0) > 0;
  const count = useBanners ? banners!.length : slides.length;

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
        {useBanners
          ? banners!.map((banner, i) => (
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
            ))
          : slides.map((slide, i) => (
              <div
                key={slide.id}
                aria-hidden={i !== index}
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}`}
                className={`absolute inset-0 transition-opacity duration-500 ${
                  i === index ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={slide.image}
                  alt={slide.title}
                  className="size-full object-cover"
                  loading={i === 0 ? "eager" : "lazy"}
                />
              </div>
            ))}
      </div>

      {/* Arrows */}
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

      {/* Dots */}
      {count > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
          {(useBanners ? banners! : slides).map((item, i) => (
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
