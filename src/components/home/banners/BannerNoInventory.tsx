import Link from "next/link";
import {
  Smartphone,
  Shirt,
  Sparkles,
  UtensilsCrossed,
  Home,
  ArrowRight,
  Package,
} from "lucide-react";

/**
 * Banner 1 — "Start Your Online Business Without Inventory".
 *
 * Pure CSS/illustration banner (no stock photos). Shows the five hero
 * categories as floating glass cards alongside a soft-gradient stage, with a
 * subtle float animation. Used as a `HeroCarousel` slide.
 */
export default function BannerNoInventory() {
  return (
    <div className="relative flex size-full flex-col justify-between overflow-hidden bg-gradient-to-br from-primary-500 via-primary-600 to-accent-500 p-7 text-white sm:p-10">
      {/* Decorative soft blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-1/3 size-72 rounded-full bg-accent-500/20 blur-3xl"
      />

      {/* Copy */}
      <div className="relative max-w-md">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white backdrop-blur">
          <Package className="size-3.5" aria-hidden="true" />
          Zero Inventory
        </p>
        <h2 className="text-2xl font-extrabold leading-tight sm:text-4xl">
          Start Your Online Business Without Inventory
        </h2>
        <p className="mt-3 text-sm text-white/90 sm:text-base">
          Resell across top categories — we handle sourcing, packing & delivery.
        </p>
        <Link
          href="/become-a-reseller"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-primary-700 transition hover:bg-white/90"
        >
          Become a Reseller
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Floating category glass cards */}
      <div className="relative mt-6 grid grid-cols-5 gap-2 sm:gap-3">
        <FloatCard icon={Smartphone} label="Electronics" delay="0s" tone="sky" />
        <FloatCard icon={Shirt} label="Fashion" delay="0.4s" tone="rose" />
        <FloatCard icon={Sparkles} label="Beauty" delay="0.8s" tone="violet" />
        <FloatCard icon={UtensilsCrossed} label="Kitchen" delay="1.2s" tone="emerald" />
        <FloatCard icon={Home} label="Home" delay="1.6s" tone="amber" />
      </div>
    </div>
  );
}

const TONE_BG: Record<string, string> = {
  sky: "bg-sky-500/20 text-sky-50",
  rose: "bg-rose-500/20 text-rose-50",
  violet: "bg-violet-500/20 text-violet-50",
  emerald: "bg-emerald-500/20 text-emerald-50",
  amber: "bg-amber-400/20 text-amber-50",
};

function FloatCard({
  icon: Icon,
  label,
  delay,
  tone,
}: {
  icon: typeof Smartphone;
  label: string;
  delay: string;
  tone: string;
}) {
  return (
    <div
      className="hero-float flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 p-2.5 text-center backdrop-blur-md sm:p-3.5"
      style={{ animationDelay: delay }}
    >
      <span className={`flex size-8 items-center justify-center rounded-xl sm:size-10 ${TONE_BG[tone]}`}>
        <Icon className="size-4 sm:size-5" aria-hidden="true" />
      </span>
      <span className="text-[10px] font-semibold sm:text-xs">{label}</span>
    </div>
  );
}
