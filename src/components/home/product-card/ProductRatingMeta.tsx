import RatingStars from "@/components/ui/RatingStars";

interface ProductRatingMetaProps {
  rating: number;
  reviewCount: number;
  soldCount: number;
  className?: string;
}

export default function ProductRatingMeta({
  rating,
  reviewCount,
  soldCount,
  className = "",
}: ProductRatingMetaProps) {
  return (
    <div className={`flex items-center gap-1.5 pt-1 text-xs text-ink-500 ${className}`}>
      <RatingStars rating={rating} starClassName="size-3.5" />
      <span>({reviewCount})</span>
      <span aria-hidden="true">&bull;</span>
      <span>{soldCount} Sold</span>
    </div>
  );
}
