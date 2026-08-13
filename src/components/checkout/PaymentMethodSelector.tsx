"use client";

import { CreditCard } from "lucide-react";
import type { PaymentMethod, PaymentMethodId } from "@/lib/checkout";

interface PaymentMethodSelectorProps {
  methods: PaymentMethod[];
  selectedId: PaymentMethodId;
  onSelect: (id: PaymentMethodId) => void;
}

/**
 * Payment method chooser. UI only — selecting a method records the choice but
 * no payment is processed. Disabled methods are future gateways (SSLCommerz,
 * Stripe) shown as "coming soon".
 */
export default function PaymentMethodSelector({
  methods,
  selectedId,
  onSelect,
}: PaymentMethodSelectorProps) {
  return (
    <section aria-labelledby="payment-heading" className="flex flex-col gap-4">
      <h2 id="payment-heading" className="text-lg font-bold text-ink-900">
        Payment Method
      </h2>

      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Choose a payment method</legend>
        {methods.map((method) => {
          const isSelected = method.id === selectedId;
          const disabled = !method.enabled;
          const inputId = `payment-method-${method.id}`;
          return (
            <label
              key={method.id}
              htmlFor={inputId}
              className={`flex items-center gap-3 rounded-2xl border p-4 transition-all duration-150 ease-out ${
                disabled
                  ? "cursor-not-allowed border-gray-100 bg-gray-50 opacity-70"
                  : isSelected
                    ? "cursor-pointer border-primary-600 bg-primary-50 shadow-sm active:scale-[0.99]"
                    : "cursor-pointer border-gray-200 hover:border-primary-200 hover:shadow-sm active:scale-[0.99]"
              }`}
            >
              <input
                id={inputId}
                type="radio"
                name="payment-method"
                checked={isSelected}
                disabled={disabled}
                onChange={() => onSelect(method.id)}
                className="size-4 border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              />
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-primary-600">
                <CreditCard className="size-4" aria-hidden="true" />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-sm font-semibold text-ink-900">{method.label}</span>
                <span className="text-xs text-ink-500">{method.description}</span>
              </span>
              {disabled && (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-ink-500">
                  Soon
                </span>
              )}
            </label>
          );
        })}
      </fieldset>

      <p className="text-xs text-ink-400">
        This is a demo checkout — no real payment is processed.
      </p>
    </section>
  );
}
