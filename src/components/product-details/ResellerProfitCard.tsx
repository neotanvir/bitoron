import { TrendingUp, Wallet } from "lucide-react";
import { formatTaka } from "@/lib/format";
import { profitMargin, totalProfit } from "@/lib/productDetail";

interface ResellerProfitCardProps {
  unitProfit: number;
  price: number;
  quantity: number;
}

/**
 * Bitoron's signature feature — surfaces how much a reseller earns on this
 * product, per unit and across the selected quantity, plus the margin.
 */
export default function ResellerProfitCard({
  unitProfit,
  price,
  quantity,
}: ResellerProfitCardProps) {
  const margin = profitMargin(unitProfit, price);
  const earned = totalProfit(unitProfit, quantity);

  return (
    <div className="rounded-2xl border border-primary-100 bg-primary-50 p-4">
      <div className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary-600 text-white">
          <Wallet className="size-4" aria-hidden="true" />
        </span>
        <h2 className="text-sm font-bold text-ink-900">Your Reseller Profit</h2>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-2xl font-bold text-primary-700">{formatTaka(unitProfit)}</p>
          <p className="text-xs text-ink-500">profit per unit</p>
        </div>

        <div className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-success-600">
          <TrendingUp className="size-4" aria-hidden="true" />
          {margin}% margin
        </div>
      </div>

      <p className="mt-3 border-t border-primary-100 pt-3 text-sm text-ink-600">
        Sell {quantity} {quantity === 1 ? "unit" : "units"} and earn{" "}
        <span className="font-bold text-primary-700">{formatTaka(earned)}</span> total.
      </p>
    </div>
  );
}
