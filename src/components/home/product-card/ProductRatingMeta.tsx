import RatingStars from "@/components/ui/RatingStars";

interface ProductRatingMetaProps {
  rating: number;
  reviewCount: number;
  soldCount: number;
  className?: string;
}

/**
 * Compact rating + sold-count line for the product card. Uses the shared
 * `RatingStars` primitive; spacing tuned for the premium card layout.
 */
export default function ProductRatingMeta({
  rating,
  reviewCount,
  soldCount,
  className = "",
}: ProductRatingMetaProps) {
  return (
    <div className={`flex items-center gap-1.5 text-xs text-ink-500 ${className}`}>
      <RatingStars rating={rating} starClassName="size-3.5" />
      <span className="font-medium text-ink-700">{rating.toFixed(1)}</span>
      <span className="text-ink-400">({reviewCount})</span>
      <span aria-hidden="true" className="text-ink-300">
        &bull;
      </span>
      <span>{soldCount} Sold</span>
    </div>
  );
}
