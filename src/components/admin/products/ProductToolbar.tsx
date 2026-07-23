"use client";

import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { PRODUCT_STATUS_OPTIONS } from "@/lib/admin/products";
import type { ProductStatus } from "@/lib/database";

interface Option {
  id: string;
  name: string;
}

interface ProductToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  categoryId: string;
  onCategoryChange: (value: string) => void;
  brandId: string;
  onBrandChange: (value: string) => void;
  categories: Option[];
  brands: Option[];
  selectedCount: number;
  onBulkStatus: (status: ProductStatus) => void;
  onBulkDelete: () => void;
}

const selectClass =
  "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

/** Interactive search + filters + bulk actions for the product list. */
export default function ProductToolbar({
  search,
  onSearchChange,
  status,
  onStatusChange,
  categoryId,
  onCategoryChange,
  brandId,
  onBrandChange,
  categories,
  brands,
  selectedCount,
  onBulkStatus,
  onBulkDelete,
}: ProductToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search products…"
            aria-label="Search products"
            className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {PRODUCT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryId}
            onChange={(event) => onCategoryChange(event.target.value)}
            className={selectClass}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by brand"
            value={brandId}
            onChange={(event) => onBrandChange(event.target.value)}
            className={selectClass}
          >
            <option value="">All brands</option>
            {brands.map((brand) => (
              <option key={brand.id} value={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>

          <Link
            href="/admin/products/new"
            className="flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Product
          </Link>
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary-100 bg-primary-50 px-4 py-2.5">
          <span className="text-sm font-semibold text-primary-700">{selectedCount} selected</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onBulkStatus("ACTIVE")}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50"
            >
              Activate
            </button>
            <button
              type="button"
              onClick={() => onBulkStatus("ARCHIVED")}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50"
            >
              Archive
            </button>
            <button
              type="button"
              onClick={onBulkDelete}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-accent-500 transition-colors hover:bg-gray-50"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
