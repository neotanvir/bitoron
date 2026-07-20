"use client";

import type { ReactNode } from "react";
import type { FilterOption, PriceRangeOption } from "@/lib/types";

interface ProductFiltersProps {
  categories: FilterOption[];
  brands: FilterOption[];
  priceRanges: PriceRangeOption[];
  availability: FilterOption[];
  ratingThresholds: readonly number[];
  selectedCategories: Set<string>;
  selectedBrands: Set<string>;
  selectedAvailability: Set<string>;
  selectedPriceRange: string | null;
  minRating: number | null;
  onToggleCategory: (id: string) => void;
  onToggleBrand: (id: string) => void;
  onToggleAvailability: (id: string) => void;
  onSelectPriceRange: (id: string | null) => void;
  onSelectRating: (rating: number | null) => void;
  onReset: () => void;
  className?: string;
}

function FilterFieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="border-t border-gray-100 py-5 first:border-t-0 first:pt-0">
      <legend className="mb-3 text-sm font-semibold text-ink-900">{legend}</legend>
      <div className="flex flex-col gap-2.5">{children}</div>
    </fieldset>
  );
}

const checkboxClasses =
  "size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";
const radioClasses =
  "size-4 border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

export default function ProductFilters({
  categories,
  brands,
  priceRanges,
  availability,
  ratingThresholds,
  selectedCategories,
  selectedBrands,
  selectedAvailability,
  selectedPriceRange,
  minRating,
  onToggleCategory,
  onToggleBrand,
  onToggleAvailability,
  onSelectPriceRange,
  onSelectRating,
  onReset,
  className = "",
}: ProductFiltersProps) {
  return (
    <div className={`rounded-2xl border border-gray-100 bg-white p-5 ${className}`}>
      <div className="flex items-center justify-between pb-1">
        <h2 className="text-base font-bold text-ink-900">Filters</h2>
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-semibold text-primary-600 hover:text-primary-700"
        >
          Reset
        </button>
      </div>

      <FilterFieldset legend="Categories">
        {categories.map((option) => (
          <label
            key={option.id}
            className="flex items-center justify-between gap-2 text-sm text-ink-700"
          >
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selectedCategories.has(option.id)}
                onChange={() => onToggleCategory(option.id)}
                className={checkboxClasses}
              />
              {option.label}
            </span>
            <span className="text-xs text-ink-400">({option.count})</span>
          </label>
        ))}
      </FilterFieldset>

      <FilterFieldset legend="Brands">
        {brands.map((option) => (
          <label
            key={option.id}
            className="flex items-center justify-between gap-2 text-sm text-ink-700"
          >
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selectedBrands.has(option.id)}
                onChange={() => onToggleBrand(option.id)}
                className={checkboxClasses}
              />
              {option.label}
            </span>
            <span className="text-xs text-ink-400">({option.count})</span>
          </label>
        ))}
      </FilterFieldset>

      <FilterFieldset legend="Price Range">
        {priceRanges.map((range) => (
          <label key={range.id} className="flex items-center gap-2 text-sm text-ink-700">
            <input
              type="radio"
              name="price-range"
              checked={selectedPriceRange === range.id}
              onChange={() => onSelectPriceRange(range.id)}
              className={radioClasses}
            />
            {range.label}
          </label>
        ))}
        {selectedPriceRange && (
          <button
            type="button"
            onClick={() => onSelectPriceRange(null)}
            className="self-start text-xs font-semibold text-primary-600 hover:text-primary-700"
          >
            Clear price filter
          </button>
        )}
      </FilterFieldset>

      <FilterFieldset legend="Availability">
        {availability.map((option) => (
          <label
            key={option.id}
            className="flex items-center justify-between gap-2 text-sm text-ink-700"
          >
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selectedAvailability.has(option.id)}
                onChange={() => onToggleAvailability(option.id)}
                className={checkboxClasses}
              />
              {option.label}
            </span>
            <span className="text-xs text-ink-400">({option.count})</span>
          </label>
        ))}
      </FilterFieldset>

      <FilterFieldset legend="Rating">
        {ratingThresholds.map((threshold) => (
          <label key={threshold} className="flex items-center gap-2 text-sm text-ink-700">
            <input
              type="radio"
              name="rating"
              checked={minRating === threshold}
              onChange={() => onSelectRating(threshold)}
              className={radioClasses}
            />
            {threshold}★ & Up
          </label>
        ))}
        {minRating !== null && (
          <button
            type="button"
            onClick={() => onSelectRating(null)}
            className="self-start text-xs font-semibold text-primary-600 hover:text-primary-700"
          >
            Clear rating filter
          </button>
        )}
      </FilterFieldset>
    </div>
  );
}
