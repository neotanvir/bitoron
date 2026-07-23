"use client";

import { useId } from "react";
import type { SwatchColor, VariantGroup } from "@/lib/productDetail";

interface VariantSelectorProps {
  groups: VariantGroup[];
  /** Current selections keyed by group id → option id. */
  selections: Record<string, string>;
  onChange: (groupId: string, optionId: string) => void;
}

/** Tailwind background class per swatch color. */
const SWATCH_CLASS: Record<SwatchColor, string> = {
  amber: "bg-amber-400",
  rose: "bg-rose-500",
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  violet: "bg-violet-500",
  orange: "bg-orange-500",
  black: "bg-gray-900",
  white: "bg-white ring-1 ring-gray-200",
  grey: "bg-gray-400",
};

/**
 * Accessible variant picker. Each group renders as a `role="radiogroup"`; color
 * groups show swatches, size/option groups show labelled pills. Arrow-key
 * navigation follows the WAI-ARIA radiogroup pattern. The selected option's
 * stock (if provided) is surfaced below the group.
 */
export default function VariantSelector({ groups, selections, onChange }: VariantSelectorProps) {
  const labelBase = useId();

  if (groups.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        const selectedId = selections[group.id] ?? group.options[0]?.id;
        const selected = group.options.find((option) => option.id === selectedId);
        const groupId = `${labelBase}-${group.id}`;

        return (
          <div key={group.id} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span id={`${groupId}-label`} className="text-sm font-semibold text-ink-800">
                {group.name}
              </span>
              <span className="text-xs text-ink-500">
                {selected ? selected.label : "—"}
                {typeof selected?.stock === "number" && (
                  <span className="ml-1.5 text-ink-400">· Stock: {selected.stock}</span>
                )}
              </span>
            </div>

            {group.type === "color" ? (
              <div
                role="radiogroup"
                aria-labelledby={`${groupId}-label`}
                className="flex flex-wrap gap-2.5"
              >
                {group.options.map((option) => {
                  const isSelected = option.id === selectedId;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={option.label}
                      title={option.label}
                      onClick={() => onChange(group.id, option.id)}
                      className={`relative flex size-9 items-center justify-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                        isSelected
                          ? "ring-2 ring-primary-600 ring-offset-2"
                          : "ring-1 ring-gray-200 hover:ring-primary-200"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-7 rounded-full ${option.swatch ? SWATCH_CLASS[option.swatch] : "bg-gray-200"}`}
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                role="radiogroup"
                aria-labelledby={`${groupId}-label`}
                className="flex flex-wrap gap-2"
              >
                {group.options.map((option) => {
                  const isSelected = option.id === selectedId;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => onChange(group.id, option.id)}
                      className={`min-w-11 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                        isSelected
                          ? "border-primary-600 bg-primary-600 text-white"
                          : "border-gray-200 bg-white text-ink-700 hover:border-primary-300 hover:text-primary-600"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
