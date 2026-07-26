import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import ProductCard from "@/components/home/ProductCard";
import type { Product } from "@/lib/types";

/** Accent colourways for the rail header icon chip. */
type RailAccent = "orange" | "rose" | "sky" | "emerald" | "violet";

const ACCENT_CHIP: Record<RailAccent, string> = {
  orange: "bg-primary-500/10 text-primary-600",
  rose: "bg-rose-500/10 text-rose-600",
  sky: "bg-sky-500/10 text-sky-600",
  emerald: "bg-emerald-500/10 text-emerald-600",
  violet: "bg-violet-500/10 text-violet-600",
};

const ACCENT_BAR: Record<RailAccent, string> = {
  orange: "bg-primary-500",
  rose: "bg-rose-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  violet: "bg-violet-500",
};

interface ProductRailProps {
  title: string;
  /** Small leading icon for the header chip. */
  icon: LucideIcon;
  /** Short subtitle under the title. */
  subtitle?: string;
  /** Colored accent for the icon chip + underline bar. */
  accent?: RailAccent;
  /** "See more" destination. */
  seeMoreHref?: string;
  /** Number of cards from index 0 to eagerly preload artwork for LCP optimization. */
  eagerCount?: number;
  products: Product[];
}

/**
 * Premium product rail: a headed section with an icon chip, title, subtitle, a
 * colored accent bar, and a "See More" link, followed by a responsive grid
 * (5 per row on desktop, fewer on smaller screens). Reuses the shared
 * `ProductCard` — no duplicated product logic. Server component by default.
 */
export default function ProductRail({
  title,
  icon: Icon,
  subtitle,
  accent = "orange",
  seeMoreHref = "/products",
  eagerCount = 0,
  products,
}: ProductRailProps) {
  return (
    <section aria-labelledby={`rail-${title.replace(/\s+/g, "-").toLowerCase()}`}>
      {/* Premium header */}
      <div className="mb-5 flex items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${ACCENT_CHIP[accent]}`}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold leading-tight text-ink-900 sm:text-xl">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-ink-500 sm:text-sm">{subtitle}</p>}
          </div>
        </div>
        <Link
          href={seeMoreHref}
          className="group/link inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-600 transition-colors hover:text-primary-700"
        >
          See More
          <ArrowRight
            className="size-4 transition-transform group-hover/link:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>

      {/* Accent underline */}
      <div className={`mb-5 h-0.5 w-16 rounded-full ${ACCENT_BAR[accent]}`} aria-hidden="true" />

      {/* Responsive grid: 5 on desktop, scales down without overflow. */}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {products.map((product, index) => (
          <li key={product.id}>
            <ProductCard product={product} priority={index < eagerCount} className="h-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
