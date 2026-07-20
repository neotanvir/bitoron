"use client";

import { useId } from "react";
import { Minus, Plus } from "lucide-react";

interface QuantitySelectorProps {
  quantity: number;
  onChange: (quantity: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  /** Shows the visible "Quantity" text label. Hide it in compact contexts (e.g. cart rows). */
  showLabel?: boolean;
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/**
 * Controlled quantity stepper. Self-contained (no external clamp dependency)
 * so it can be reused anywhere — product detail buy box, cart rows, etc. A
 * unique label id is generated per instance so multiple selectors can coexist
 * on one page.
 */
export default function QuantitySelector({
  quantity,
  onChange,
  min = 1,
  max = 99,
  disabled = false,
  showLabel = true,
}: QuantitySelectorProps) {
  const labelId = useId();

  return (
    <div className="flex items-center gap-3">
      {showLabel && (
        <span id={labelId} className="text-sm font-semibold text-ink-800">
          Quantity
        </span>
      )}

      <div
        role="group"
        aria-labelledby={showLabel ? labelId : undefined}
        aria-label={showLabel ? undefined : "Quantity"}
        className="flex items-center rounded-full border border-gray-200"
      >
        <button
          type="button"
          onClick={() => onChange(clamp(quantity - 1, min, max))}
          disabled={disabled || quantity <= min}
          aria-label="Decrease quantity"
          className="flex size-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-40"
        >
          <Minus className="size-4" aria-hidden="true" />
        </button>

        <input
          type="number"
          inputMode="numeric"
          value={quantity}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(event) => onChange(clamp(Number(event.target.value), min, max))}
          aria-label="Quantity"
          className="h-10 w-12 border-x border-gray-200 bg-transparent text-center text-sm font-semibold text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-40 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />

        <button
          type="button"
          onClick={() => onChange(clamp(quantity + 1, min, max))}
          disabled={disabled || quantity >= max}
          aria-label="Increase quantity"
          className="flex size-10 items-center justify-center rounded-full text-ink-700 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:pointer-events-none disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
