"use client";

import { LayoutGrid, List, SlidersHorizontal } from "lucide-react";
import type { SortOption } from "@/lib/types";

interface ProductsToolbarProps {
  resultCount: number;
  sortOptions: SortOption[];
  sortBy: string;
  onSortChange: (id: string) => void;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  onOpenFilters: () => void;
}

export default function ProductsToolbar({
  resultCount,
  sortOptions,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  onOpenFilters,
}: ProductsToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenFilters}
          className="flex h-10 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-ink-700 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 lg:hidden"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters
        </button>
        <p className="text-sm text-ink-500">
          <span className="font-semibold text-ink-900">{resultCount}</span>{" "}
          product{resultCount === 1 ? "" : "s"} found
        </p>
      </div>

      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-ink-600">
          Sort by
          <select
            value={sortBy}
            onChange={(event) => onSortChange(event.target.value)}
            className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {sortOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <div
          role="group"
          aria-label="Toggle grid or list view"
          className="flex items-center gap-1 rounded-lg border border-gray-200 p-1"
        >
          <button
            type="button"
            onClick={() => onViewModeChange("grid")}
            aria-pressed={viewMode === "grid"}
            aria-label="Grid view"
            className={`flex size-8 items-center justify-center rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              viewMode === "grid"
                ? "bg-primary-600 text-white"
                : "text-ink-500 hover:bg-gray-50"
            }`}
          >
            <LayoutGrid className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("list")}
            aria-pressed={viewMode === "list"}
            aria-label="List view"
            className={`flex size-8 items-center justify-center rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
              viewMode === "list"
                ? "bg-primary-600 text-white"
                : "text-ink-500 hover:bg-gray-50"
            }`}
          >
            <List className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
