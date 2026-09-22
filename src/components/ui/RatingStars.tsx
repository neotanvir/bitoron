import type { CSSProperties } from "react";

interface RatingStarsProps {
  rating: number;
  className?: string;
  /** Star size as a Tailwind size token (e.g. "size-3.5", "size-4"). */
  starClassName?: string;
}

/** Star edge length per supported size token (matches Tailwind's size-* scale). */
const STAR_SIZES: Record<string, string> = {
  "size-3": "0.75rem",
  "size-3.5": "0.875rem",
  "size-4": "1rem",
  "size-5": "1.25rem",
};

/**
 * Five-star rating. Each row of stars is a single element masked with the
 * lucide "star" glyph (see `.rating-stars` in globals.css) instead of five
 * inline SVGs — product grids render dozens of these, and the SVG markup was
 * the largest part of the homepage HTML.
 */
export default function RatingStars({
  rating,
  className = "",
  starClassName = "size-4",
}: RatingStarsProps) {
  const clamped = Math.max(0, Math.min(5, rating));
  const style = { "--star-size": STAR_SIZES[starClassName] ?? STAR_SIZES["size-4"] } as CSSProperties;

  return (
    <span
      className={`relative inline-flex ${className}`}
      role="img"
      aria-label={`Rated ${clamped} out of 5 stars`}
      style={style}
    >
      {/* Sized by the stars themselves, so the fill percentage stays correct even when a
          parent stretches the outer element. */}
      <span className="relative block" aria-hidden="true">
        <span className="rating-stars text-gray-300" />
        <span
          className="absolute inset-y-0 left-0 overflow-hidden text-primary-500"
          style={{ width: `${(clamped / 5) * 100}%` }}
        >
          <span className="rating-stars" />
        </span>
      </span>
    </span>
  );
}
