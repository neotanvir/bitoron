"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import DataTable, { type Column } from "@/components/admin/DataTable";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge, { type BadgeTone } from "@/components/admin/Badge";
import ProductStatusBadge from "@/components/admin/products/ProductStatusBadge";
import ProductImage from "@/components/ui/ProductImage";
import { formatTaka } from "@/lib/format";
import { stockStatusLabel } from "@/lib/admin";
import type { StockStatus } from "@/lib/admin";
import type { ProductListItem } from "@/lib/admin/products";

/** Badge tone for each stock status. */
const STOCK_TONE: Record<StockStatus, BadgeTone> = {
  IN_STOCK: "green",
  LOW_STOCK: "amber",
  OUT_OF_STOCK: "red",
};

interface ProductTableProps {
  products: ProductListItem[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onRequestDelete: (product: ProductListItem) => void;
}

export default function ProductTable({
  products,
  selectedIds,
  onToggle,
  onToggleAll,
  onRequestDelete,
}: ProductTableProps) {
  const router = useRouter();
  const allSelected = products.length > 0 && products.every((product) => selectedIds.has(product.id));

  const columns: Column<ProductListItem>[] = [
    {
      header: (
        <input
          type="checkbox"
          checked={allSelected}
          onChange={onToggleAll}
          aria-label="Select all products on this page"
          className="size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        />
      ),
      cell: (product) => (
        <input
          type="checkbox"
          checked={selectedIds.has(product.id)}
          onChange={() => onToggle(product.id)}
          aria-label={`Select ${product.name}`}
          className="size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        />
      ),
    },
    {
      header: "Product",
      className: "min-w-[220px] max-w-[360px]",
      cell: (product) => (
        <div className="flex items-center gap-3">
          {product.imageUrl && (
            <ProductImage
              src={product.imageUrl}
              alt=""
              className="size-10 shrink-0 rounded-lg"
              sizes="40px"
            />
          )}
          <div className="min-w-0 max-w-full">
            <Link
              href={`/admin/products/${product.id}/edit`}
              className="block line-clamp-2 break-words leading-snug font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              {product.name}
            </Link>
            <p className="text-xs text-ink-400">{product.sku ?? "No SKU"}</p>
          </div>
        </div>
      ),
    },
    { header: "Category", hideBelow: "md", cell: (product) => product.categoryName },
    { header: "Brand", hideBelow: "lg", cell: (product) => product.brandName ?? "—" },
    { header: "Price", align: "right", cell: (product) => formatTaka(product.price) },
    {
      header: "Profit",
      align: "right",
      hideBelow: "md",
      cell: (product) => <span className="text-success-600">{formatTaka(product.profit)}</span>,
    },
    {
      header: "Available",
      align: "right",
      hideBelow: "lg",
      cell: (product) =>
        product.stock === null ? (
          "—"
        ) : (
          <span className={product.available === 0 ? "font-semibold text-accent-500" : undefined}>
            {product.available}
          </span>
        ),
    },
    {
      header: "Stock",
      cell: (product) =>
        product.stock === null ? (
          "—"
        ) : (
          <Badge tone={STOCK_TONE[product.stockStatus]}>
            {stockStatusLabel(product.stockStatus)}
          </Badge>
        ),
    },
    {
      header: "Status",
      hideBelow: "md",
      cell: (product) => <ProductStatusBadge status={product.status} />,
    },
    {
      header: "",
      align: "right",
      cell: (product) => (
        <ActionMenu
          items={[
            { label: "View", href: `/admin/products/${product.id}` },
            { label: "Edit", href: `/admin/products/${product.id}/edit` },
            { label: "View in store", href: `/products/${product.slug}` },
            { label: "Delete", danger: true, onSelect: () => onRequestDelete(product) },
          ]}
        />
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={products}
      getRowId={(product) => product.id}
      onRowClick={(product) => router.push(`/admin/products/${product.id}/edit`)}
      emptyTitle="No products found"
      emptyDescription="Try adjusting your search or filters."
    />
  );
}
