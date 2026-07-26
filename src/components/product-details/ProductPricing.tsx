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
  const savings = originalPrice > price ? originalPrice - price : 0;

  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span className="text-3xl font-extrabold text-ink-900">{formatTaka(price)}</span>
      {originalPrice > price && (
        <span className="text-base text-ink-400 line-through">{formatTaka(originalPrice)}</span>
      )}
      {savings > 0 && (
        <span className="rounded-full bg-accent-500/10 px-3 py-1 text-xs font-bold text-accent-500">
          Save {formatTaka(savings)} ({discountPercent}%)
        </span>
      )}
    </div>
  );
}
