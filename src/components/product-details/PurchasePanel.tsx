"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import ProductPricing from "@/components/product-details/ProductPricing";
import ResellerProfitCard from "@/components/product-details/ResellerProfitCard";
import QuantitySelector from "@/components/product-details/QuantitySelector";
import ProductActions from "@/components/product-details/ProductActions";
import { MIN_QUANTITY } from "@/lib/productDetail";

interface PurchasePanelProps {
  price: number;
  originalPrice: number;
  discountPercent: number;
  profit: number;
  inStock: boolean;
}

/**
 * Client orchestrator for the buy box: owns the quantity state and wires the
 * pricing, reseller profit, quantity, and action components together. All
 * derived values come from the pure helpers in `@/lib/productDetail`.
 */
export default function PurchasePanel({
  price,
  originalPrice,
  discountPercent,
  profit,
  inStock,
}: PurchasePanelProps) {
  const [quantity, setQuantity] = useState(MIN_QUANTITY);

  return (
    <div className="flex flex-col gap-5">
      <ProductPricing
        price={price}
        originalPrice={originalPrice}
        discountPercent={discountPercent}
      />

      {inStock ? (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-success-600">
          <CheckCircle2 className="size-4" aria-hidden="true" />
          In Stock
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-400">
          <XCircle className="size-4" aria-hidden="true" />
          Out of Stock
        </p>
      )}

      <ResellerProfitCard unitProfit={profit} price={price} quantity={quantity} />

      <QuantitySelector quantity={quantity} onChange={setQuantity} disabled={!inStock} />

      <ProductActions inStock={inStock} />
    </div>
  );
}
