import { Wallet } from "lucide-react";
import ProductImage from "@/components/ui/ProductImage";
import { formatTaka } from "@/lib/format";
import type { CartItem } from "@/lib/cart";
import type { OrderSummaryTotals } from "@/lib/checkout";
import ResellerOnly from "@/components/product-details/ResellerOnly";

interface OrderSummaryProps {
  items: CartItem[];
  totals: OrderSummaryTotals;
  deliveryLabel: string;
}

export default function OrderSummary({ items, totals, deliveryLabel }: OrderSummaryProps) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-bold text-ink-900">Order Summary</h2>

      <ul className="flex flex-col gap-3">
        {items.map(({ product, quantity }) => (
          <li key={product.id} className="flex items-center gap-3">
            <div className="relative shrink-0">
              <ProductImage
                src={product.image}
                alt={product.name}
                className="size-12 rounded-lg border border-gray-100"
                sizes="48px"
              />
              <span className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-ink-800 text-[10px] font-semibold text-white">
                {quantity}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 text-sm font-medium text-ink-900">{product.name}</p>
              <p className="text-xs text-ink-400">{product.brand}</p>
            </div>
            <span className="text-sm font-semibold text-ink-900">
              {formatTaka(product.price * quantity)}
            </span>
          </li>
        ))}
      </ul>

      <dl className="flex flex-col gap-2 border-t border-gray-100 pt-4 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-ink-500">Subtotal</dt>
          <dd className="font-semibold text-ink-900">{formatTaka(totals.subtotal)}</dd>
        </div>

        <div className="flex items-center justify-between">
          <dt className="text-ink-500">Delivery ({deliveryLabel})</dt>
          <dd className="font-semibold text-ink-900">{formatTaka(totals.deliveryFee)}</dd>
        </div>

        {totals.discount > 0 && (
          <div className="flex items-center justify-between">
            <dt className="text-ink-500">Discount</dt>
            <dd className="font-semibold text-accent-500">−{formatTaka(totals.discount)}</dd>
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

      <div className="flex items-center justify-between border-t border-gray-100 pt-4">
        <span className="text-sm font-semibold text-ink-800">Total</span>
        <span className="text-lg font-bold text-ink-900">{formatTaka(totals.total)}</span>
      </div>
    </div>
  );
}
