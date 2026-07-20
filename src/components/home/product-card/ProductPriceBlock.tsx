import { formatTaka } from "@/lib/format";

interface ProductPriceBlockProps {
  price: number;
  originalPrice: number;
  profit: number;
}

export default function ProductPriceBlock({
  price,
  originalPrice,
  profit,
}: ProductPriceBlockProps) {
  return (
    <>
      <div className="flex items-baseline gap-2">
        <span className="text-base font-bold text-ink-900">{formatTaka(price)}</span>
        <span className="text-xs text-ink-400 line-through">{formatTaka(originalPrice)}</span>
      </div>

      <p className="text-xs font-semibold text-success-600">Profit {formatTaka(profit)}</p>
    </>
  );
}
