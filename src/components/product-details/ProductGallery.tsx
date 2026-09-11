"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
} from "lucide-react";
import WishlistButton from "@/components/home/product-card/WishlistButton";
import { useVariantSelection } from "@/components/product-details/VariantSelectionProvider";
import { cloudinaryDeliveryUrl } from "@/lib/media/cloudinaryTransform";
import { galleryForSelection } from "@/lib/productDetail";
import type { GalleryImage } from "@/lib/productDetail";
import type { Product } from "@/lib/types";

interface ProductGalleryProps {
  productName: string;
  /** Full product, so the wishlist toggle can store a snapshot. */
  product: Product;
  gallery: GalleryImage[];
  discountPercent: number;
}

/**
 * Premium product gallery.
 *
 * Desktop: large square main image with hover-to-zoom, a horizontal thumbnail
 * strip below, prev/next arrows, and a fullscreen lightbox.
 * Mobile: swipeable main image with dots; arrows hidden (swipe is primary).
 *
 * When only one image exists, thumbnails, arrows, and dots are hidden.
 *
 * Zoom is disabled under `prefers-reduced-motion`.
 */
export default function ProductGallery({
  productName,
  product,
  gallery: productGallery,
  discountPercent,
}: ProductGalleryProps) {
  // The selected variant's image, when it has one, leads the gallery; the
  // product's own images are always kept and follow it. Outside a provider
  // (or with no variant image) this is the unchanged product gallery.
  const sharedSelection = useVariantSelection();
  const gallery = useMemo(
    () =>
      sharedSelection
        ? galleryForSelection(productGallery, sharedSelection.groups, sharedSelection.selections)
        : productGallery,
    [productGallery, sharedSelection],
  );
  const leadImageSrc = gallery[0]?.src;

  const [activeIndex, setActiveIndex] = useState(0);

  // Switching variants swaps the leading image, so return to it rather than
  // leaving the shopper on a stale index that now points at another picture.
  useEffect(() => {
    setActiveIndex(0);
  }, [leadImageSrc]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom, setZoom] = useState({ active: false, x: 50, y: 50 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);

  const hasMultiple = gallery.length > 1;
  const activeImage = gallery[activeIndex] ?? gallery[0];

  const goTo = useCallback(
    (next: number) => {
      if (!hasMultiple) return;
      setActiveIndex(() => (next + gallery.length) % gallery.length);
    },
    [gallery.length, hasMultiple],
  );

  // Detect reduced-motion preference (zoom is a transform animation).
  useEffect(() => {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  // Lightbox keyboard handling + focus trap + body scroll lock.
  useEffect(() => {
    if (!lightboxOpen) return;

    const previousActive = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxOpen(false);
      if (event.key === "ArrowRight") goTo(activeIndex + 1);
      if (event.key === "ArrowLeft") goTo(activeIndex - 1);
      if (event.key === "Tab" && lightboxRef.current) {
        // Simple focus trap: keep focus within the lightbox container.
        const focusable = lightboxRef.current.querySelectorAll<HTMLElement>(
          'button, [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // Move focus into the lightbox for screen readers.
    queueMicrotask(() => lightboxRef.current?.focus());

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previousActive?.focus?.();
    };
  }, [lightboxOpen, activeIndex, goTo]);

  function handleZoomMove(event: React.MouseEvent<HTMLDivElement>) {
    if (reducedMotion || !mainRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    setZoom({ active: true, x, y });
  }

  // Touch swipe for the main image (mobile).
  function handleTouchStart(event: React.TouchEvent) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }
  function handleTouchEnd(event: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const delta = event.changedTouches[0]?.clientX - touchStartX.current;
    if (Math.abs(delta) > 40) {
      goTo(activeIndex + (delta < 0 ? 1 : -1));
    }
    touchStartX.current = null;
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Main image */}
      <div className="group relative">
        <div
          ref={mainRef}
          onMouseEnter={() => !reducedMotion && setZoom((z) => ({ ...z, active: true }))}
          onMouseLeave={() => setZoom((z) => ({ ...z, active: false }))}
          onMouseMove={handleZoomMove}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative aspect-square w-full cursor-zoom-in overflow-hidden rounded-2xl border border-gray-100 bg-white"
        >
          <Image
            src={cloudinaryDeliveryUrl(activeImage.src, "gallery-main")}
            alt={activeImage.alt}
            fill
            unoptimized
            priority={activeIndex === 0}
            sizes="(max-width: 1024px) 100vw, 50vw"
            className={`object-cover transition-transform duration-200 ease-out ${
              zoom.active && !reducedMotion ? "scale-[1.8]" : "scale-100"
            }`}
            style={
              zoom.active && !reducedMotion
                ? { transformOrigin: `${zoom.x}% ${zoom.y}%` }
                : undefined
            }
          />

          {discountPercent > 0 && (
            <span className="pointer-events-none absolute left-4 top-4 rounded-full bg-accent-500 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
              -{discountPercent}%
            </span>
          )}

          {/* Zoom hint */}
          {!reducedMotion && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-xs font-semibold text-ink-600 opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100"
            >
              <Maximize2 className="size-3.5" />
              Hover to zoom
            </span>
          )}

          <WishlistButton productName={productName} product={product} />
        </div>

        {/* Prev / Next arrows (desktop, multiple images only) */}
        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-700 shadow-sm transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next image"
              className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-ink-700 shadow-sm transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Expand to lightbox */}
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="View image fullscreen"
          className="absolute bottom-3 left-3 flex size-10 items-center justify-center rounded-full bg-white/90 text-ink-700 shadow-sm transition hover:bg-white hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Maximize2 className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Mobile dots */}
      {hasMultiple && (
        <div className="flex justify-center gap-1.5 sm:hidden" aria-hidden="true">
          {gallery.map((image, index) => (
            <span
              key={image.id}
              className={`h-1.5 rounded-full transition-colors ${
                index === activeIndex ? "w-5 bg-primary-600" : "w-1.5 bg-gray-300"
              }`}
            />
          ))}
        </div>
      )}

      {/* Thumbnail strip */}
      {hasMultiple && (
        <ul
          className="hidden gap-3 sm:grid sm:grid-cols-4"
          aria-label={`${productName} images`}
        >
          {gallery.map((image, index) => {
            const isActive = index === activeIndex;
            return (
              <li key={image.id}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-pressed={isActive}
                  aria-label={`Show image ${index + 1} of ${gallery.length}`}
                  className={`block w-full overflow-hidden rounded-xl border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                    isActive
                      ? "border-primary-600 ring-1 ring-primary-600"
                      : "border-gray-100 hover:border-primary-200"
                  }`}
                >
                  <Image
                    src={cloudinaryDeliveryUrl(image.src, "gallery-thumb")}
                    alt={image.alt}
                    width={120}
                    height={120}
                    unoptimized
                    className="aspect-square w-full object-cover"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Lightbox */}
      {lightboxOpen && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} image ${activeIndex + 1} of ${gallery.length}`}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 outline-none"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close image viewer"
            className="absolute right-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>

          {hasMultiple && (
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ChevronLeft className="size-6" aria-hidden="true" />
            </button>
          )}

          <div
            className="relative aspect-square w-full max-w-3xl"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <Image
              src={cloudinaryDeliveryUrl(activeImage.src, "gallery-lightbox")}
              alt={activeImage.alt}
              fill
              unoptimized
              sizes="100vw"
              className="object-contain"
            />
          </div>

          {hasMultiple && (
            <button
              type="button"
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next image"
              className="absolute right-3 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ChevronRight className="size-6" aria-hidden="true" />
            </button>
          )}

          {/* Lightbox thumbnail dots */}
          {hasMultiple && (
            <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2">
              {gallery.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`Go to image ${index + 1}`}
                  aria-current={index === activeIndex}
                  className={`h-2 rounded-full transition-all ${
                    index === activeIndex ? "w-6 bg-white" : "w-2 bg-white/40 hover:bg-white/70"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
