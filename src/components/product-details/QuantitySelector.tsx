"use client";

import { Minus, Plus } from "lucide-react";
import { MAX_QUANTITY, MIN_QUANTITY, clampQuantity } from "@/lib/productDetail";

interface QuantitySelectorProps {
  quantity: number;
  onChange: (quantity: number) => void;
  disabled?: boolean;
}

export default function QuantitySelector({
  quantity,
  onChange,
  disabled = false,
}: QuantitySelectorProps) {
  return (
    <div className="flex items-center gap-3">
      <span id="quantity-label" className="text-sm font-semibold text-ink-800">
        Quantity
      </span>

      <div
        role="group"
        aria-labelledby="quantity-label"
        className="flex items-center rounded-full border border-gray-200"
      >
        <button
          type="button"
          onClick={() => onChange(clampQuantity(quantity - 1))}
          disabled={disabled || quantity <= MIN_QUANTITY}
          aria-label="Decrease quantity"
          className="flex size-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-40"
        >
          <Minus className="size-4" aria-hidden="true" />
        </button>

        <input
          type="number"
          inputMode="numeric"
          value={quantity}
          min={MIN_QUANTITY}
          max={MAX_QUANTITY}
          disabled={disabled}
          onChange={(event) => onChange(clampQuantity(Number(event.target.value)))}
          aria-label="Quantity"
          className="h-10 w-12 border-x border-gray-200 bg-transparent text-center text-sm font-semibold text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />

        <button
          type="button"
          onClick={() => onChange(clampQuantity(quantity + 1))}
          disabled={disabled || quantity >= MAX_QUANTITY}
          aria-label="Increase quantity"
          className="flex size-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
