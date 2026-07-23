import { CheckCircle2, Truck, Wallet, AlertTriangle } from "lucide-react";
import type { DeliveryInfo as DeliveryInfoContent } from "@/lib/productDetail";

interface DeliveryInfoProps {
  delivery: DeliveryInfoContent;
  inStock: boolean;
  stock: number;
}

/**
 * Delivery and fulfilment messaging for the buy box: stock status, ETA, cash
 * on delivery, and a low-stock warning when on-hand units are at or below the
 * threshold.
 */
export default function DeliveryInfo({ delivery, inStock, stock }: DeliveryInfoProps) {
  const lowStock = inStock && stock <= delivery.lowStockThreshold;

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-gray-100 bg-gray-50/60 p-4 text-sm">
      <p
        className={`flex items-center gap-2 font-semibold ${
          inStock ? "text-success-600" : "text-ink-400"
        }`}
      >
        <CheckCircle2 className="size-4" aria-hidden="true" />
        {inStock ? "In Stock" : "Out of Stock"}
      </p>

      <p className="flex items-center gap-2 text-ink-600">
        <Truck className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
        {delivery.estimate}
      </p>

      {delivery.cashOnDelivery && (
        <p className="flex items-center gap-2 text-ink-600">
          <Wallet className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
          Cash on Delivery available
        </p>
      )}

      {lowStock && (
        <p className="flex items-center gap-2 font-semibold text-accent-500">
          <AlertTriangle className="size-4" aria-hidden="true" />
          Only {stock} left — order soon!
        </p>
      )}
    </div>
  );
}
