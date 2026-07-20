"use client";

import FilterCheckboxGroup from "@/components/products/FilterCheckboxGroup";
import FilterRadioGroup from "@/components/products/FilterRadioGroup";
import type { FilterOption, PriceRangeOption, ProductListFilterState } from "@/lib/types";

interface ProductFiltersProps {
  categories: FilterOption[];
  brands: FilterOption[];
  priceRanges: PriceRangeOption[];
  availability: FilterOption[];
  ratingThresholds: readonly number[];
  filters: ProductListFilterState;
  onToggleCategory: (id: string) => void;
  onToggleBrand: (id: string) => void;
  onToggleAvailability: (id: string) => void;
  onSelectPriceRange: (id: string | null) => void;
  onSelectRating: (rating: number | null) => void;
  onReset: () => void;
  className?: string;
}

export default function ProductFilters({
  categories,
  brands,
  priceRanges,
  availability,
  ratingThresholds,
  filters,
  onToggleCategory,
  onToggleBrand,
  onToggleAvailability,
  onSelectPriceRange,
  onSelectRating,
  onReset,
  className = "",
}: ProductFiltersProps) {
  const ratingOptions = ratingThresholds.map((threshold) => ({
    id: String(threshold),
    label: `${threshold}★ & Up`,
  }));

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

      <FilterCheckboxGroup
        legend="Categories"
        options={categories}
        selected={filters.categories}
        onToggle={onToggleCategory}
      />

      <FilterCheckboxGroup
        legend="Brands"
        options={brands}
        selected={filters.brands}
        onToggle={onToggleBrand}
      />

      <FilterRadioGroup
        legend="Price Range"
        name="price-range"
        options={priceRanges.map((range) => ({ id: range.id, label: range.label }))}
        selectedId={filters.priceRange}
        onSelect={onSelectPriceRange}
        clearLabel="Clear price filter"
      />

      <FilterCheckboxGroup
        legend="Availability"
        options={availability}
        selected={filters.availability}
        onToggle={onToggleAvailability}
      />

      <FilterRadioGroup
        legend="Rating"
        name="rating"
        options={ratingOptions}
        selectedId={filters.minRating !== null ? String(filters.minRating) : null}
        onSelect={(id) => onSelectRating(id !== null ? Number(id) : null)}
        clearLabel="Clear rating filter"
      />
    </div>
  );
}
