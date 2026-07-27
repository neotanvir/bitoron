import { Wallet } from "lucide-react";
import { formatTaka } from "@/lib/format";
import type { CartTotals } from "@/lib/cart";
import ResellerOnly from "@/components/product-details/ResellerOnly";

interface CartSummaryProps {
  totals: CartTotals;
  className?: string;
}

/**
 * Money breakdown for the cart (drawer and page). Presentation only — it just
 * renders the already-computed `CartTotals`. Shipping/tax are intentionally
 * absent until checkout exists; `total` currently equals the subtotal.
 */
export default function CartSummary({ totals, className = "" }: CartSummaryProps) {
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <h2 className="text-base font-bold text-ink-900">Order Summary</h2>

      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-ink-500">
            Subtotal ({totals.itemCount} {totals.itemCount === 1 ? "item" : "items"})
          </dt>
          <dd className="font-semibold text-ink-900">{formatTaka(totals.subtotal)}</dd>
        </div>

        {totals.savings > 0 && (
          <div className="flex items-center justify-between">
            <dt className="text-ink-500">You save</dt>
            <dd className="font-semibold text-accent-500">
              −{formatTaka(totals.savings)}
            </dd>
          </div>
        )}

        <ResellerOnly>
          <div className="flex items-center justify-between rounded-xl bg-primary-50 px-3 py-2">
            <dt className="flex items-center gap-1.5 font-semibold text-ink-800">
              <Wallet className="size-4 text-primary-600" aria-hidden="true" />
              Reseller profit
            </dt>
            <dd className="font-bold text-primary-700">{formatTaka(totals.totalProfit)}</dd>
          </div>
        </ResellerOnly>
      </dl>

      <div className="flex items-center justify-between border-t border-gray-100 pt-3">
        <span className="text-sm font-semibold text-ink-800">Total</span>
        <span className="text-lg font-bold text-ink-900">{formatTaka(totals.subtotal)}</span>
      </div>
    </div>
  );
}
