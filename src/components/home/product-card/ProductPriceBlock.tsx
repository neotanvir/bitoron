import { formatTaka } from "@/lib/format";
import ResellerProfitPill from "@/components/ui/ResellerProfitPill";

interface ProductPriceBlockProps {
  price: number;
  originalPrice: number;
  profit: number;
  /** Shows reseller profit pill. Off by default for public visitors/retail customers. */
  showProfit?: boolean;
}

/**
 * Price block: current price (bold), old price (struck-through, muted), and an
 * optional reseller profit pill for authenticated resellers.
 */
export default function ProductPriceBlock({
  price,
  originalPrice,
  profit,
  showProfit = false,
}: ProductPriceBlockProps) {
  const hasDiscount = originalPrice > price;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2">
        <span className="text-base font-extrabold text-ink-900">{formatTaka(price)}</span>
        {hasDiscount && (
          <span className="text-xs text-ink-400 line-through">{formatTaka(originalPrice)}</span>
        )}
      </div>
      {showProfit ? (
        <span className="inline-flex w-fit items-center rounded-full bg-success-500/10 px-2 py-0.5 text-[11px] font-semibold text-success-600">
          Profit {formatTaka(profit)}
        </span>
      ) : (
        <ResellerProfitPill profit={profit} />
      )}
    </div>
  );
}
