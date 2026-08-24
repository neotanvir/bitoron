import Link from "next/link";
import {
  Smartphone,
  Truck,
  Users,
  ArrowRight,
  Package,
  ShoppingCart,
  Star,
} from "lucide-react";

/**
 * Banner 4 — "Join Bangladesh's Growing Reseller Network".
 *
 * Combines category chips, a delivery van, a mobile-shopping motif, and
 * success metrics as glass cards over a soft primary→rose gradient. Pure CSS
 * illustration. Used as a `HeroCarousel` slide.
 */
export default function BannerNetwork() {
  return (
    <div className="relative flex size-full flex-col justify-between overflow-hidden bg-gradient-to-br from-primary-500 via-primary-600 to-primary-700 p-7 text-white sm:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 top-10 size-72 rounded-full bg-white/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 size-64 rounded-full bg-primary-400/20 blur-2xl"
      />

      <div className="relative max-w-md">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide backdrop-blur">
          <Users className="size-3.5" aria-hidden="true" />
          Join the Network
        </p>
        <h2 className="text-2xl font-extrabold leading-tight sm:text-4xl">
          Join Bangladesh&apos;s Growing Reseller Network
        </h2>
        <p className="mt-3 text-sm text-white/90 sm:text-base">
          Thousands of resellers are already earning — your turn is next.
        </p>
        <Link
          href="/become-a-reseller"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-primary-700 transition hover:bg-white/90"
        >
          Become a Reseller
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Scene: mobile shopping + delivery + metrics */}
      <div className="relative mt-6 grid grid-cols-3 items-end gap-2 sm:gap-3">
        {/* Mobile shopping motif */}
        <div className="hero-float flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 p-3 backdrop-blur-md sm:p-4">
          <span className="flex size-8 items-center justify-center rounded-xl bg-white/20 sm:size-10">
            <Smartphone className="size-4 sm:size-5" aria-hidden="true" />
          </span>
          <span className="text-[10px] font-semibold sm:text-xs">Shop on mobile</span>
        </div>

        {/* Delivery van */}
        <div
          className="hero-float-slow flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 p-3 backdrop-blur-md sm:p-4"
          style={{ animationDelay: "0.6s" }}
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-white/20 sm:size-10">
            <Truck className="size-4 sm:size-5" aria-hidden="true" />
          </span>
          <span className="text-[10px] font-semibold sm:text-xs">Doorstep delivery</span>
        </div>

        {/* Success metrics */}
        <div
          className="hero-pop-in flex flex-col items-center gap-1 rounded-2xl bg-white px-2.5 py-3 text-rose-600 shadow-lg sm:px-3"
          style={{ animationDelay: "0.9s" }}
        >
          <p className="flex items-center gap-1 text-sm font-extrabold sm:text-base">
            <Star className="size-3.5 fill-current" aria-hidden="true" />
            4.9
          </p>
          <p className="text-[9px] font-medium text-ink-500 sm:text-[10px]">10k+ resellers</p>
          <p className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
            <Package className="size-3" aria-hidden="true" />
            500k orders
          </p>
        </div>
      </div>

      {/* Category chips */}
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {["Electronics", "Fashion", "Beauty", "Home", "Kitchen"].map((category) => (
          <span
            key={category}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold backdrop-blur sm:text-xs"
          >
            <ShoppingCart className="size-3" aria-hidden="true" />
            {category}
          </span>
        ))}
      </div>
    </div>
  );
}
