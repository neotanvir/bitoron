import RatingStars from "@/components/ui/RatingStars";

interface ProductMetaProps {
  name: string;
  brand: string;
  categoryLabel: string;
  rating: number;
  reviewCount: number;
  soldCount: number;
}

export default function ProductMeta({
  name,
  brand,
  categoryLabel,
  rating,
  reviewCount,
  soldCount,
}: ProductMetaProps) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary-600">
        {categoryLabel}
      </p>

      <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">{name}</h1>

      <p className="text-sm text-ink-500">
        Brand: <span className="font-semibold text-ink-800">{brand}</span>
      </p>

      <div className="flex items-center gap-2 pt-1 text-sm text-ink-500">
        <RatingStars rating={rating} starClassName="size-4" />
        <span className="font-semibold text-ink-800">{rating}</span>
        <span>({reviewCount} reviews)</span>
        <span aria-hidden="true">&bull;</span>
        <span>{soldCount} Sold</span>
      </div>
    </div>
  );
}
