"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import ProductPricing from "@/components/product-details/ProductPricing";
import ResellerProfitCard from "@/components/product-details/ResellerProfitCard";
import QuantitySelector from "@/components/ui/QuantitySelector";
import ProductActions from "@/components/product-details/ProductActions";
import { useCart } from "@/components/cart/CartProvider";
import { MIN_QUANTITY } from "@/lib/productDetail";
import type { Product } from "@/lib/types";

interface PurchasePanelProps {
  product: Product;
}

/**
 * Client orchestrator for the buy box: owns the quantity state and wires the
 * pricing, reseller profit, quantity, and action components together. Adds the
 * selected quantity to the cart via the cart provider. Derived money values
 * come from the pure helpers in `@/lib/productDetail`.
 */
export default function PurchasePanel({ product }: PurchasePanelProps) {
  const [quantity, setQuantity] = useState(MIN_QUANTITY);
  const { addItem, openCart } = useCart();

  function handleAddToCart() {
    addItem(product, quantity);
    openCart();
  }

  return (
    <div className="flex flex-col gap-5">
      <ProductPricing
        price={product.price}
        originalPrice={product.originalPrice}
        discountPercent={product.discountPercent}
      />

      {product.inStock ? (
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

      <ResellerProfitCard
        unitProfit={product.profit}
        price={product.price}
        quantity={quantity}
      />

      <QuantitySelector quantity={quantity} onChange={setQuantity} disabled={!product.inStock} />

      <ProductActions inStock={product.inStock} onAddToCart={handleAddToCart} />
    </div>
  );
}
