"use client";

import { Truck } from "lucide-react";
import { formatTaka } from "@/lib/format";
import type { DeliveryMethod, DeliveryMethodId } from "@/lib/checkout";

interface DeliveryMethodSelectorProps {
  methods: DeliveryMethod[];
  selectedId: DeliveryMethodId;
  onSelect: (id: DeliveryMethodId) => void;
}

export default function DeliveryMethodSelector({
  methods,
  selectedId,
  onSelect,
}: DeliveryMethodSelectorProps) {
  return (
    <section aria-labelledby="delivery-heading" className="flex flex-col gap-4">
      <h2 id="delivery-heading" className="text-lg font-bold text-ink-900">
        Delivery Method
      </h2>

      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Choose a delivery method</legend>
        {methods.map((method) => {
          const isSelected = method.id === selectedId;
          return (
            <label
              key={method.id}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition-all duration-150 ease-out active:scale-[0.99] ${
                isSelected
                  ? "border-primary-600 bg-primary-50 shadow-sm"
                  : "border-gray-200 hover:border-primary-200 hover:shadow-sm"
              }`}
            >
              <input
                type="radio"
                name="delivery-method"
                checked={isSelected}
                onChange={() => onSelect(method.id)}
                className="size-4 border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              />
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-primary-600">
                <Truck className="size-4" aria-hidden="true" />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-sm font-semibold text-ink-900">{method.label}</span>
                <span className="text-xs text-ink-500">
                  {method.description} · {method.etaDays}
                </span>
              </span>
              <span className="text-sm font-bold text-ink-900">
                {formatTaka(method.fee)}
              </span>
            </label>
          );
        })}
      </fieldset>
    </section>
  );
}
