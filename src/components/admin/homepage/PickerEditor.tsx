"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";

export interface PickerOption {
  id: string;
  label: string;
  sublabel?: string;
}

interface PickerEditorProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  options: PickerOption[];
  addLabel: string;
  emptyLabel?: string;
}

/**
 * Ordered multi-select over a pool of options (products / categories / brands).
 * Selected items can be reordered and removed; the dropdown offers the rest.
 */
export default function PickerEditor({
  selectedIds,
  onChange,
  options,
  addLabel,
  emptyLabel = "No items selected yet.",
}: PickerEditorProps) {
  const [toAdd, setToAdd] = useState("");

  const byId = new Map(options.map((option) => [option.id, option]));
  const available = options.filter((option) => !selectedIds.includes(option.id));

  function add() {
    if (!toAdd || selectedIds.includes(toAdd)) return;
    onChange([...selectedIds, toAdd]);
    setToAdd("");
  }

  function remove(id: string) {
    onChange(selectedIds.filter((existing) => existing !== id));
  }

  function move(index: number, direction: "up" | "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-3">
      {selectedIds.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-ink-400">
          {emptyLabel}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100">
          {selectedIds.map((id, index) => {
            const option = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-3 bg-white px-3 py-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-gray-100 text-xs font-semibold text-ink-500">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-900">
                    {option?.label ?? id}
                  </p>
                  {option?.sublabel && (
                    <p className="truncate text-xs text-ink-400">{option.sublabel}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => move(index, "up")}
                    disabled={index === 0}
                    aria-label="Move up"
                    className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
                  >
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, "down")}
                    disabled={index === selectedIds.length - 1}
                    aria-label="Move down"
                    className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:text-ink-300"
                  >
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(id)}
                    aria-label="Remove"
                    className="flex size-7 items-center justify-center rounded-md text-accent-500 hover:bg-gray-100"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex gap-2">
        <select
          value={toAdd}
          onChange={(event) => setToAdd(event.target.value)}
          aria-label={addLabel}
          className="h-10 flex-1 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <option value="">{addLabel}</option>
          {available.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={add}
          disabled={!toAdd}
          className="h-10 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Add
        </button>
      </div>
    </div>
  );
}
