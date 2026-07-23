import RatingStars from "@/components/ui/RatingStars";

interface ProductMetaProps {
  name: string;
  brand: string;
  categoryLabel: string;
  rating: number;
  reviewCount: number;
  soldCount: number;
}

/**
 * Product heading block: category, title, brand, and the rating / review /
 * sold line. The price block is rendered separately (by the purchase panel)
 * so it can sit between the title and the rating line in the buy-box order.
 */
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

      <h1 className="text-2xl font-bold leading-tight text-ink-900 sm:text-3xl">{name}</h1>

      <p className="text-sm text-ink-500">
        Brand: <span className="font-semibold text-ink-800">{brand}</span>
      </p>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-sm text-ink-500">
        <RatingStars rating={rating} starClassName="size-4" />
        <span className="font-semibold text-ink-800">{rating}</span>
        <span>({reviewCount} reviews)</span>
        <span aria-hidden="true">&bull;</span>
        <span className="font-medium text-ink-600">{soldCount} Sold</span>
      </div>
    </div>
  );
}
