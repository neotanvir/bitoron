import { CheckCircle2, Truck, Wallet, Zap, AlertTriangle, MapPin } from "lucide-react";
import { formatTaka } from "@/lib/format";
import { DEFAULT_DELIVERY_CONFIG } from "@/lib/delivery/config";
import type { DeliveryInfo as DeliveryInfoContent } from "@/lib/productDetail";

interface DeliveryInfoProps {
  delivery: DeliveryInfoContent;
  inStock: boolean;
  stock: number;
}

/**
 * Delivery & fulfilment messaging for the buy box, driven by the configurable
 * `DeliveryConfig`. Shows Inside Dhaka and Outside Dhaka charges + ETAs, and
 * same-day delivery only when eligible (configurable). Replaces the old
 * single-estimate "Nationwide Express Delivery" line.
 */
export default function DeliveryInfo({ delivery, inStock, stock }: DeliveryInfoProps) {
  const config = DEFAULT_DELIVERY_CONFIG;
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

      {/* Inside Dhaka */}
      <div className="flex items-center justify-between gap-2 text-ink-600">
        <span className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
          Inside Dhaka
        </span>
        <span className="flex items-center gap-1.5 text-right">
          <span className="font-semibold text-ink-800">{formatTaka(config.insideDhaka.charge)}</span>
          <span className="text-xs text-ink-400">· {config.insideDhaka.eta}</span>
        </span>
      </div>

      {/* Same-day (only when eligible) */}
      {config.sameDayAvailable && (
        <div className="flex items-center justify-between gap-2 text-ink-600">
          <span className="flex items-center gap-2">
            <Zap className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
            Same-day (Dhaka)
          </span>
          <span className="text-right text-xs text-ink-500">{config.sameDayEta}</span>
        </div>
      )}

      {/* Outside Dhaka */}
      <div className="flex items-center justify-between gap-2 text-ink-600">
        <span className="flex items-center gap-2">
          <Truck className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
          Outside Dhaka
        </span>
        <span className="flex items-center gap-1.5 text-right">
          <span className="font-semibold text-ink-800">{formatTaka(config.outsideDhaka.charge)}</span>
          <span className="text-xs text-ink-400">· {config.outsideDhaka.eta}</span>
        </span>
      </div>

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
