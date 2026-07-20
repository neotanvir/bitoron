import { formatTaka } from "@/lib/format";

interface ProductPricingProps {
  price: number;
  originalPrice: number;
  discountPercent: number;
}

export default function ProductPricing({
  price,
  originalPrice,
  discountPercent,
}: ProductPricingProps) {
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span className="text-3xl font-bold text-ink-900">{formatTaka(price)}</span>
      <span className="text-base text-ink-400 line-through">{formatTaka(originalPrice)}</span>
      {discountPercent > 0 && (
        <span className="rounded-full bg-accent-500/10 px-2.5 py-1 text-xs font-bold text-accent-500">
          Save {discountPercent}%
        </span>
      )}
    </div>
  );
}
