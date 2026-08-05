"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ProductToolbar from "@/components/admin/products/ProductToolbar";
import ProductTable from "@/components/admin/products/ProductTable";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import {
  getAdminProductsAction,
  deleteAdminProductAction,
  type AdminProductListItem,
} from "@/app/actions/admin/catalogActions";
import type { ProductListItem } from "@/lib/admin/products";
import type { ProductStatus } from "@prisma/client";

const PAGE_SIZE = 8;

interface ProductsManagerProps {
  initialProducts?: AdminProductListItem[];
  categories?: Array<{ id: string; name: string }>;
  brands?: Array<{ id: string; name: string }>;
}

export default function ProductsManager({
  initialProducts = [],
  categories = [],
  brands = [],
}: ProductsManagerProps) {
  const [products, setProducts] = useState<AdminProductListItem[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<ProductListItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const refreshProducts = async () => {
    const res = await getAdminProductsAction({
      search,
      categoryId: categoryFilter || undefined,
      brandId: brandFilter || undefined,
      status: (statusFilter as ProductStatus) || undefined,
    });
    if (res.success) {
      setProducts(res.products);
    }
  };

  // Search/filter changes only ever updated local state before — the fetched
  // `products` array never changed, so search silently did nothing and
  // pagination always paginated the full unfiltered catalog. Re-query
  // whenever any of these change (debounced, so search doesn't fire a
  // request per keystroke); page itself stays a pure client-side slice of
  // whatever `products` currently holds.
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const timeout = setTimeout(() => {
      refreshProducts();
    }, 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter, categoryFilter, brandFilter]);

  const rows = useMemo<ProductListItem[]>(() => {
    return products.map((product) => {
      const stock = product.stockQuantity;
      const stockStatusVal = stock <= 0 ? "OUT_OF_STOCK" : stock <= 5 ? "LOW_STOCK" : "IN_STOCK";
      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        brandName: product.brandName,
        categoryName: product.categoryName,
        status: product.status as ProductStatus,
        price: product.price,
        cost: product.cost,
        profit: product.price - product.cost,
        sku: product.sku,
        stock,
        reservedStock: 0,
        reorderLevel: 5,
        available: stock,
        stockStatus: stockStatusVal as never,
        ratingAverage: product.ratingAverage,
        ratingCount: 0,
      };
    });
  }, [products]);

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

  async function bulkStatus(status: ProductStatus) {
    const { updateAdminProductAction } = await import("@/app/actions/admin/catalogActions");
    for (const id of selectedIds) {
      await updateAdminProductAction({ id, status });
    }
    setSelectedIds(new Set());
    await refreshProducts();
  }

  async function confirmDelete() {
    if (deleteTarget) {
      await deleteAdminProductAction(deleteTarget.id);
      await refreshProducts();
    }
    setDeleteTarget(null);
  }

  async function confirmBulkDelete() {
    for (const id of selectedIds) {
      await deleteAdminProductAction(id);
    }
    setSelectedIds(new Set());
    setBulkDeleteOpen(false);
    await refreshProducts();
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
