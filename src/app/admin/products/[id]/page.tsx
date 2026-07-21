import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ImageIcon, Star } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ProductStatusBadge from "@/components/admin/products/ProductStatusBadge";
import ProductDetailActions from "@/components/admin/products/ProductDetailActions";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import ProductImage from "@/components/ui/ProductImage";
import { formatTaka } from "@/lib/format";
import { getAdminProductDetail } from "@/lib/admin/products";

interface ProductDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminProductDetailPage({ params }: ProductDetailPageProps) {
  const { id } = await params;
  const product = await getAdminProductDetail(id);
  if (!product) notFound();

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
        action={<ProductDetailActions productId={product.id} productName={product.name} />}
      />

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
        {product.imageUrl ? (
          <ProductImage
            src={product.imageUrl}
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
            <Stat label="Price" value={formatTaka(product.price)} />
            <Stat label="Cost" value={formatTaka(product.cost)} />
            <Stat
              label="Profit"
              value={<span className="text-success-600">{formatTaka(product.profit)}</span>}
            />
            <Stat label="SKU" value={product.sku ?? "—"} mono />
            <Stat
              label="Stock"
              value={
                product.stock === null ? (
                  "—"
                ) : (
                  <span className={product.stock === 0 ? "text-accent-500" : undefined}>
                    {product.stock}
                  </span>
                )
              }
            />
            <Stat label="Brand" value={product.brandName ?? "—"} />
            <Stat label="Category" value={product.categoryName} />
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
              {product.description ?? "No description yet."}
            </p>
          </div>
        </div>
      </div>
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
