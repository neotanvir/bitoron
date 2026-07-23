"use client";

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

interface ListEditorProps<T extends { id: string }> {
  items: T[];
  onChange: (items: T[]) => void;
  createItem: () => T;
  addLabel: string;
  emptyLabel?: string;
  itemLabel: (item: T, index: number) => string;
  renderItem: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
}

/**
 * Generic add/remove/reorder editor for a list of identified items. Each item's
 * fields are rendered via `renderItem`, which receives an `update` patcher.
 * Reused across banner/collection/promo-block/testimonial/FAQ editors.
 */
export default function ListEditor<T extends { id: string }>({
  items,
  onChange,
  createItem,
  addLabel,
  emptyLabel = "Nothing here yet.",
  itemLabel,
  renderItem,
}: ListEditorProps<T>) {
  function update(id: string, patch: Partial<T>) {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function remove(id: string) {
    onChange(items.filter((item) => item.id !== id));
  }

  function move(index: number, direction: "up" | "down") {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && (
        <p className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-ink-400">
          {emptyLabel}
        </p>
      )}

      {items.map((item, index) => (
        <div key={item.id} className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              {itemLabel(item, index)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => move(index, "up")}
                disabled={index === 0}
                aria-label="Move up"
                className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-200 disabled:cursor-not-allowed disabled:text-ink-300"
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => move(index, "down")}
                disabled={index === items.length - 1}
                aria-label="Move down"
                className="flex size-7 items-center justify-center rounded-md text-ink-500 hover:bg-gray-200 disabled:cursor-not-allowed disabled:text-ink-300"
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => remove(item.id)}
                aria-label="Remove"
                className="flex size-7 items-center justify-center rounded-md text-accent-500 hover:bg-gray-200"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {renderItem(item, (patch) => update(item.id, patch))}
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...items, createItem()])}
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 py-2.5 text-sm font-semibold text-ink-600 transition-colors hover:border-primary-300 hover:bg-primary-50/40"
      >
        <Plus className="size-4" aria-hidden="true" />
        {addLabel}
      </button>
    </div>
  );
}
