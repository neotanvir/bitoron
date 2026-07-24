"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ProductToolbar from "@/components/admin/products/ProductToolbar";
import ProductTable from "@/components/admin/products/ProductTable";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import {
  useAdminService,
  useBrands,
  useCategories,
  useProducts,
} from "@/lib/admin/store";
import { availableQuantity, stockStatus } from "@/lib/admin";
import type { ProductListItem } from "@/lib/admin/products";
import type { ProductStatus } from "@/lib/database";

const PAGE_SIZE = 8;

/**
 * Client-side product list backed by the admin store: search, filter,
 * paginate, bulk status/delete, and single delete — all persisted through the
 * store service.
 */
export default function ProductsManager() {
  const products = useProducts();
  const categories = useCategories();
  const brands = useBrands();
  const service = useAdminService();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<ProductListItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const categoryName = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );
  const brandName = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);

  const rows = useMemo<ProductListItem[]>(() => {
    const query = search.trim().toLowerCase();
    return products
      .filter((product) => {
        if (statusFilter && product.status !== statusFilter) return false;
        if (categoryFilter && product.categoryId !== categoryFilter) return false;
        if (brandFilter && product.brandId !== brandFilter) return false;
        if (query) {
          const haystack = `${product.name} ${product.sku}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .map((product) => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.images[0]?.url ?? null,
        brandName: product.brandId ? (brandName.get(product.brandId) ?? null) : null,
        categoryName: categoryName.get(product.categoryId) ?? "—",
        status: product.status,
        price: product.price,
        cost: product.cost,
        profit: product.price - product.cost,
        sku: product.sku || null,
        stock: product.stock,
        reservedStock: product.reservedStock ?? 0,
        reorderLevel: product.reorderLevel,
        available: availableQuantity(product),
        stockStatus: stockStatus(product),
        ratingAverage: product.ratingAverage,
        ratingCount: product.ratingCount,
      }));
  }, [products, search, statusFilter, categoryFilter, brandFilter, brandName, categoryName]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function resetPage() {
    setPage(1);
  }

  function toggle(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelectedIds((current) => {
      const allSelected = pageRows.length > 0 && pageRows.every((row) => current.has(row.id));
      if (allSelected) return new Set();
      return new Set(pageRows.map((row) => row.id));
    });
  }

  function bulkStatus(status: ProductStatus) {
    service.products.setStatus([...selectedIds], status);
    setSelectedIds(new Set());
  }

  function confirmDelete() {
    if (deleteTarget) service.products.remove([deleteTarget.id]);
    setDeleteTarget(null);
  }

  function confirmBulkDelete() {
    service.products.remove([...selectedIds]);
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <ProductToolbar
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          resetPage();
        }}
        status={statusFilter}
        onStatusChange={(value) => {
          setStatusFilter(value);
          resetPage();
        }}
        categoryId={categoryFilter}
        onCategoryChange={(value) => {
          setCategoryFilter(value);
          resetPage();
        }}
        brandId={brandFilter}
        onBrandChange={(value) => {
          setBrandFilter(value);
          resetPage();
        }}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        brands={brands.map((b) => ({ id: b.id, name: b.name }))}
        selectedCount={selectedIds.size}
        onBulkStatus={bulkStatus}
        onBulkDelete={() => setBulkDeleteOpen(true)}
      />

      <ProductTable
        products={pageRows}
        selectedIds={selectedIds}
        onToggle={toggle}
        onToggleAll={toggleAll}
        onRequestDelete={setDeleteTarget}
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-ink-500">
          {rows.length === 0
            ? "No products"
            : `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(
                rows.length,
                currentPage * PAGE_SIZE,
              )} of ${rows.length}`}
        </p>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              aria-label="Previous page"
              className="flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="text-sm font-medium text-ink-700">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              aria-label="Next page"
              className="flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete “${deleteTarget.name}”?` : ""}
        description="This removes the product from the catalog. You can re-add it later."
        confirmLabel="Delete"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selectedIds.size} product${selectedIds.size === 1 ? "" : "s"}?`}
        description="This removes the selected products from the catalog."
        confirmLabel="Delete"
        danger
        onConfirm={confirmBulkDelete}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </div>
  );
}
