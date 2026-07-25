import Link from "next/link";
import { Truck, Banknote, MapPin, ArrowRight, Package } from "lucide-react";

/**
 * Banner 2 — "10,000+ Products Ready To Sell".
 *
 * Highlights fulfilment trust signals (Fast Delivery, Cash on Delivery,
 * Nationwide Shipping) as glass feature cards over a soft indigo→primary
 * gradient. Pure CSS illustration. Used as a `HeroCarousel` slide.
 */
export default function BannerCatalog() {
  return (
    <div className="relative flex size-full flex-col justify-between overflow-hidden bg-gradient-to-br from-violet-600 via-primary-600 to-primary-500 p-7 text-white sm:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-1/4 size-72 rounded-full bg-violet-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -bottom-10 size-64 rounded-full bg-white/10 blur-2xl"
      />

      <div className="relative max-w-md">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide backdrop-blur">
          <Package className="size-3.5" aria-hidden="true" />
          Huge Catalog
        </p>
        <h2 className="text-2xl font-extrabold leading-tight sm:text-4xl">
          10,000+ Products Ready To Sell
        </h2>
        <p className="mt-3 text-sm text-white/90 sm:text-base">
          Pick from electronics, fashion, beauty, home & more — start earning today.
        </p>
        <Link
          href="/products"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-primary-700 transition hover:bg-white/90"
        >
          Browse Products
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Trust feature cards */}
      <div className="relative mt-6 grid grid-cols-3 gap-2 sm:gap-3">
        <FeatureCard icon={Truck} title="Fast Delivery" subtitle="2–5 days" delay="0s" />
        <FeatureCard icon={Banknote} title="Cash on Delivery" subtitle="Pay on arrival" delay="0.4s" />
        <FeatureCard icon={MapPin} title="Nationwide" subtitle="All of Bangladesh" delay="0.8s" />
      </div>
    </div>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  subtitle,
  delay,
}: {
  icon: typeof Truck;
  title: string;
  subtitle: string;
  delay: string;
}) {
  return (
    <div
      className="hero-pop-in flex flex-col gap-1 rounded-2xl bg-white/15 p-3 backdrop-blur-md sm:p-4"
      style={{ animationDelay: delay }}
    >
      <span className="flex size-8 items-center justify-center rounded-xl bg-white/20 sm:size-10">
        <Icon className="size-4 sm:size-5" aria-hidden="true" />
      </span>
      <p className="text-xs font-bold sm:text-sm">{title}</p>
      <p className="text-[10px] text-white/80 sm:text-xs">{subtitle}</p>
    </div>
  );
}
