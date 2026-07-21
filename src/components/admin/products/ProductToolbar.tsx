import Link from "next/link";
import { Plus } from "lucide-react";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import { PRODUCT_STATUS_OPTIONS } from "@/lib/admin/products";
import type { BrandOption, CategoryOption } from "@/lib/admin/products";

interface ProductToolbarProps {
  categories: CategoryOption[];
  brands: BrandOption[];
  selectedCount: number;
}

/**
 * Search + filters + "Add Product" for the product list, composed from the
 * existing admin `FilterBar`/`SearchBar`/`FilterSelect`. Search and filters
 * are presentational only (same intentional scope as the rest of the admin
 * dashboard — see `SearchBar`'s doc comment); re-querying the repository on
 * change is a follow-up.
 */
export default function ProductToolbar({ categories, brands, selectedCount }: ProductToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      <FilterBar search={<SearchBar placeholder="Search products…" />}>
        <FilterSelect
          label="Status"
          options={PRODUCT_STATUS_OPTIONS.map((option) => option.label)}
        />
        <FilterSelect label="Category" options={categories.map((category) => category.name)} />
        <FilterSelect label="Brand" options={brands.map((brand) => brand.name)} />
        <Link
          href="/admin/products/new"
          className="flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add Product
        </Link>
      </FilterBar>

      {selectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary-100 bg-primary-50 px-4 py-2.5">
          <span className="text-sm font-semibold text-primary-700">
            {selectedCount} selected
          </span>
          <div className="flex flex-wrap gap-2">
            {["Activate", "Archive", "Delete"].map((action) => (
              <button
                key={action}
                type="button"
                disabled
                title="Bulk actions aren't connected yet — placeholder only"
                className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-ink-400 cursor-not-allowed"
              >
                {action}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
