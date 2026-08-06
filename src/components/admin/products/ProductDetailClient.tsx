"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ImageIcon, Loader2, Pencil, Star, Trash2 } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductStatusBadge from "@/components/admin/products/ProductStatusBadge";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import ProductImage from "@/components/ui/ProductImage";
import { formatTaka } from "@/lib/format";
import Badge, { type BadgeTone } from "@/components/admin/Badge";
import { availableQuantity, stockStatus, stockStatusLabel } from "@/lib/admin";
import type { StockStatus } from "@/lib/admin";
import { getMediaUrl } from "@/lib/media";
import {
  useAdminHydrated,
  useAdminService,
  useBrands,
  useCategories,
  useProduct,
} from "@/lib/admin/store";

const STOCK_TONE: Record<StockStatus, BadgeTone> = {
  IN_STOCK: "green",
  LOW_STOCK: "amber",
  OUT_OF_STOCK: "red",
};

export default function ProductDetailClient({ id }: { id: string }) {
  const router = useRouter();
  const product = useProduct(id);
  const hydrated = useAdminHydrated();
  const service = useAdminService();
  const categories = useCategories();
  const brands = useBrands();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!product) {
    if (!hydrated) {
      return (
        <div className="flex items-center gap-2 py-16 text-ink-400">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <span>Loading product…</span>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4 py-10">
        <p className="text-sm text-ink-600">This product could not be found.</p>
        <Link href="/admin/products" className="text-sm font-semibold text-primary-600">
          Back to Products
        </Link>
      </div>
    );
  }

  const categoryName = categories.find((c) => c.id === product.categoryId)?.name ?? "—";
  const brandName = product.brandId
    ? (brands.find((b) => b.id === product.brandId)?.name ?? "—")
    : "—";
  const image = product.images[0] ? getMediaUrl(product.images[0]) || null : null;

  const available = availableQuantity(product);
  const status = stockStatus(product);
  const dimensions = product.dimensions;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-primary-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Products
      </Link>

      <AdminPageHeader
        title={product.name}
        description={`/${product.slug}`}
        action={
          <div className="flex gap-2">
            <Link
              href={`/admin/products/${product.id}/edit`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
            >
              <Pencil className="size-4" aria-hidden="true" />
              Edit
            </Link>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-gray-200 px-4 text-sm font-semibold text-accent-500 transition-colors hover:bg-gray-50"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </button>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        {image ? (
          <ProductImage
            src={image}
            alt={product.name}
            className="aspect-square w-full rounded-2xl border border-gray-100"
            sizes="280px"
          />
        ) : (
          <PlaceholderArt
            icon={ImageIcon}
            tone="neutral"
            className="aspect-square w-full rounded-2xl border border-gray-100"
            iconClassName="size-10"
          />
        )}

        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4 rounded-2xl border border-gray-100 bg-white p-5 sm:grid-cols-4">
            <Stat label="Status" value={<ProductStatusBadge status={product.status} />} />
            <Stat label="Cost Price" value={formatTaka(product.cost)} />
            <Stat label="Selling Price" value={formatTaka(product.price)} />
            <Stat
              label="Profit"
              value={<span className="text-success-600">{formatTaka(product.price - product.cost)}</span>}
            />
            <Stat label="SKU" value={product.sku || "—"} mono />
            <Stat label="Barcode" value={product.barcode || "—"} mono />
            <Stat label="Brand" value={brandName} />
            <Stat label="Category" value={categoryName} />
          </div>

          {/* Inventory */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="text-sm font-bold text-ink-900">Inventory</h2>
            <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Stock Quantity" value={String(product.stock)} />
              <Stat label="Reserved Quantity" value={String(product.reservedStock ?? 0)} />
              <Stat
                label="Available Quantity"
                value={
                  <span className={available === 0 ? "text-accent-500" : undefined}>
                    {available}
                  </span>
                }
              />
              <Stat label="Low Stock Threshold" value={String(product.reorderLevel)} />
              <Stat
                label="Stock Status"
                value={<Badge tone={STOCK_TONE[status]}>{stockStatusLabel(status)}</Badge>}
              />
            </div>
          </div>

          {/* Physical + tags */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="text-sm font-bold text-ink-900">Physical & Tags</h2>
            <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Weight" value={product.weight != null ? `${product.weight} g` : "—"} />
              <Stat
                label="Dimensions (L×W×H)"
                value={
                  dimensions
                    ? `${dimensions.length} × ${dimensions.width} × ${dimensions.height} cm`
                    : "—"
                }
              />
              <div className="sm:col-span-2">
                <p className="text-xs font-medium text-ink-400">Tags</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {product.tags && product.tags.length > 0 ? (
                    product.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-ink-700"
                      >
                        {tag}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-ink-400">—</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="text-sm font-bold text-ink-900">Rating</h2>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-700">
              <Star className="size-4 fill-primary-500 text-primary-500" aria-hidden="true" />
              {product.ratingAverage.toFixed(1)}
              <span className="text-ink-400">({product.ratingCount} reviews)</span>
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5">
            <h2 className="text-sm font-bold text-ink-900">Description</h2>
            <p className="mt-2 text-sm text-ink-600">
              {product.description || "No description yet."}
            </p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={`Delete “${product.name}”?`}
        description="This removes the product from the catalog."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          service.products.remove([product.id]);
          router.push("/admin/products");
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

function Stat({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs font-medium text-ink-400">{label}</p>
      <p className={`mt-1 text-sm font-semibold text-ink-900 ${mono ? "font-mono" : ""}`}>{value}</p>
    </div>
  );
}
