import Link from "next/link";
import { Users, ShoppingCart, Bike, BadgeDollarSign, ArrowRight, TrendingUp } from "lucide-react";

/**
 * Banner 3 — "Earn High Profit Every Month".
 *
 * Illustrates the reseller lifecycle (Reseller → Customer → Courier → Profit)
 * as a horizontal flow of glass cards with an animated profit badge. Pure CSS
 * illustration, no stock photos. Used as a `HeroCarousel` slide.
 */
export default function BannerProfit() {
  return (
    <div className="relative flex size-full flex-col justify-between overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-700 to-primary-700 p-7 text-white sm:p-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 size-72 rounded-full bg-emerald-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 bottom-0 size-64 rounded-full bg-primary-500/20 blur-2xl"
      />

      <div className="relative max-w-md">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide backdrop-blur">
          <TrendingUp className="size-3.5" aria-hidden="true" />
          High Profit
        </p>
        <h2 className="text-2xl font-extrabold leading-tight sm:text-4xl">
          Earn High Profit Every Month
        </h2>
        <p className="mt-3 text-sm text-white/90 sm:text-base">
          Share products, get orders, and earn — we handle the rest.
        </p>
        <Link
          href="/become-a-reseller"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-emerald-700 transition hover:bg-white/90"
        >
          Start Earning
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Lifecycle flow */}
      <div className="relative mt-6 flex items-center justify-between gap-1 sm:gap-2">
        <FlowStep icon={Users} label="Reseller" delay="0s" />
        <Connector />
        <FlowStep icon={ShoppingCart} label="Customer" delay="0.3s" />
        <Connector />
        <FlowStep icon={Bike} label="Courier" delay="0.6s" />
        <Connector />
        {/* Animated profit badge */}
        <div
          className="hero-float-slow flex flex-col items-center gap-1 rounded-2xl bg-white px-2.5 py-2 text-emerald-700 shadow-lg sm:px-3 sm:py-3"
          aria-label="Profit earned"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 sm:size-10">
            <BadgeDollarSign className="size-4 sm:size-5" aria-hidden="true" />
          </span>
          <p className="text-xs font-extrabold sm:text-sm">+৳ Profit</p>
        </div>
      </div>
    </div>
  );
}

function FlowStep({
  icon: Icon,
  label,
  delay,
}: {
  icon: typeof Users;
  label: string;
  delay: string;
}) {
  return (
    <div
      className="hero-pop-in flex flex-col items-center gap-1 rounded-2xl bg-white/15 p-2.5 text-center backdrop-blur-md sm:p-3.5"
      style={{ animationDelay: delay }}
    >
      <span className="flex size-8 items-center justify-center rounded-xl bg-white/20 sm:size-10">
        <Icon className="size-4 sm:size-5" aria-hidden="true" />
      </span>
      <span className="text-[10px] font-semibold sm:text-xs">{label}</span>
    </div>
  );
}

function Connector() {
  return (
    <span aria-hidden="true" className="h-0.5 flex-1 rounded-full bg-white/30" />
  );
}
