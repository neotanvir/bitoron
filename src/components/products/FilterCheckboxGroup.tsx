"use client";

import type { FilterOption } from "@/lib/types";

interface FilterCheckboxGroupProps {
  legend: string;
  options: FilterOption[];
  selected: string[];
  onToggle: (id: string) => void;
}

export default function FilterCheckboxGroup({
  legend,
  options,
  selected,
  onToggle,
}: FilterCheckboxGroupProps) {
  return (
    <fieldset className="border-t border-gray-100 py-5 first:border-t-0 first:pt-0">
      <legend className="mb-3 text-sm font-semibold text-ink-900">{legend}</legend>
      <div className="flex flex-col gap-2.5">
        {options.map((option) => (
          <label
            key={option.id}
            className="flex items-center justify-between gap-2 text-sm text-ink-700"
          >
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.includes(option.id)}
                onChange={() => onToggle(option.id)}
                className="size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
              />
              {option.label}
            </span>
            <span className="text-xs text-ink-400">({option.count})</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
