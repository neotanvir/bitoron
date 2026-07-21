"use client";

import { useState } from "react";
import ProductToolbar from "@/components/admin/products/ProductToolbar";
import ProductTable from "@/components/admin/products/ProductTable";
import Pagination from "@/components/admin/Pagination";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import type { BrandOption, CategoryOption, ProductListItem } from "@/lib/admin/products";

interface ProductsAdminClientProps {
  products: ProductListItem[];
  categories: CategoryOption[];
  brands: BrandOption[];
  page: number;
  pageSize: number;
  total: number;
}

/**
 * Owns the interactive state for the product list — bulk selection and the
 * delete-confirmation dialog — so `page.tsx` can stay a server component that
 * only fetches data. No repository mutation is called on confirm: mock
 * repositories reject deletes, matching the "no CRUD persistence" scope.
 */
export default function ProductsAdminClient({
  products,
  categories,
  brands,
  page,
  pageSize,
  total,
}: ProductsAdminClientProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<ProductListItem | null>(null);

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
      const allSelected = products.length > 0 && products.every((product) => current.has(product.id));
      if (allSelected) return new Set();
      return new Set(products.map((product) => product.id));
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <ProductToolbar categories={categories} brands={brands} selectedCount={selectedIds.size} />

      <ProductTable
        products={products}
        selectedIds={selectedIds}
        onToggle={toggle}
        onToggleAll={toggleAll}
        onRequestDelete={setDeleteTarget}
      />

      <Pagination page={page} pageSize={pageSize} total={total} baseHref="/admin/products" />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : ""}
        description="This is a UI preview — deleting isn't connected to a database yet, so nothing will actually be removed."
        confirmLabel="Delete"
        danger
        onConfirm={() => setDeleteTarget(null)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
