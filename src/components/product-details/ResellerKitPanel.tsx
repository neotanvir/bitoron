"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  TrendingUp,
  Percent,
  Download,
  Image as ImageIcon,
  Video,
  FileText,
} from "lucide-react";
import { formatTaka } from "@/lib/format";
import { profitMargin, suggestedProfit } from "@/lib/productDetail";
import type { MarketingAsset } from "@/lib/productDetail";
import type { Product } from "@/lib/types";
import ShareActions from "@/components/product-details/ShareActions";

interface ResellerKitPanelProps {
  product: Product;
  /** Absolute product URL for share actions. */
  productUrl: string;
  suggestedPrice: number;
  /** Live caption text — owned by the parent purchase panel, which renders the editable Facebook Caption section. */
  caption: string;
  marketingAssets: MarketingAsset[];
  /** Notifies parent component when the reseller modifies their custom selling price. */
  onSellingPriceChange?: (price: number) => void;
}

const ASSET_ICON = {
  image: ImageIcon,
  video: Video,
  caption: FileText,
} as const;

/**
 * Bitoron's signature reseller toolkit. A reseller sets their own selling price
 * and sees their live profit against the resolved reseller purchase price
 * (`product.resellerCost` — never the raw `price - profit` subtraction, which
 * only held while resellerPrice/cost were the same field). Also surfaces
 * downloadable marketing assets and share actions using the caption edited in
 * the purchase panel's Facebook Caption section.
 */
export default function ResellerKitPanel({
  product,
  productUrl,
  suggestedPrice: initialSuggested,
  caption,
  marketingAssets,
  onSellingPriceChange,
}: ResellerKitPanelProps) {
  const cost = product.resellerCost;
  const minSellingPrice = product.minSellingPrice;
  const [sellingPrice, setSellingPrice] = useState(
    initialSuggested > 0 ? initialSuggested : product.price + Math.round(product.profit * 1.2),
  );

  useEffect(() => {
    onSellingPriceChange?.(sellingPrice);
  }, [sellingPrice, onSellingPriceChange]);

  const profit = useMemo(() => suggestedProfit(cost, sellingPrice), [cost, sellingPrice]);
  const margin = useMemo(() => profitMargin(profit, sellingPrice), [profit, sellingPrice]);
  const belowFloor = minSellingPrice > 0 && sellingPrice < minSellingPrice;

  return (
    <section
      aria-labelledby="reseller-kit-heading"
      className="rounded-2xl border border-primary-100 bg-primary-50/40 p-5 sm:p-6"
    >
      <div className="flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-full bg-primary-600 text-white">
          <Wallet className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="reseller-kit-heading" className="text-base font-bold text-ink-900">
            Reseller Kit
          </h2>
          <p className="text-xs text-ink-500">Sell this product and earn — no inventory needed.</p>
        </div>
      </div>

      {/* Reseller purchase price + MSP floor */}
      <div className="mt-5 grid gap-3 grid-cols-2">
        <div className="rounded-xl bg-white p-3 ring-1 ring-primary-100">
          <span className="text-xs font-semibold text-ink-500">Reseller Purchase Price</span>
          <p className="mt-0.5 text-lg font-bold text-ink-900">{formatTaka(cost)}</p>
          <p className="text-xs text-ink-400">What you pay Bitoron</p>
        </div>
        <div className="rounded-xl bg-white p-3 ring-1 ring-primary-100">
          <span className="text-xs font-semibold text-ink-500">Minimum Selling Price</span>
          <p className="mt-0.5 text-lg font-bold text-ink-900">{formatTaka(minSellingPrice)}</p>
          <p className="text-xs text-ink-400">Your price floor</p>
        </div>
      </div>

      {/* Editable selling price + live profit */}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ink-800">Reseller Selling Price (৳)</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={sellingPrice}
            onChange={(event) => setSellingPrice(Math.max(0, Number(event.target.value) || 0))}
            aria-invalid={belowFloor || undefined}
            className={`h-11 rounded-xl border bg-white px-3 text-base font-semibold text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${belowFloor ? "border-accent-500" : "border-gray-200"}`}
          />
          {belowFloor ? (
            <span className="text-xs font-medium text-accent-500">
              Below the minimum selling price of {formatTaka(minSellingPrice)} — orders at this price will be rejected.
            </span>
          ) : (
            <span className="text-xs text-ink-400">Price you charge the customer.</span>
          )}
        </label>

        <div className="flex flex-col justify-center rounded-xl bg-white p-3.5 ring-1 ring-primary-100">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-success-600">
            <TrendingUp className="size-4" aria-hidden="true" />
            Estimated profit per unit
          </span>
          <span className="mt-0.5 text-2xl font-bold text-primary-700">{formatTaka(profit)}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-500">
            <Percent className="size-3.5" aria-hidden="true" />
            Profit Margin: {margin}%
          </span>
        </div>
      </div>

      {/* Marketing assets */}
      {marketingAssets.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-ink-800">Marketing Assets</h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {marketingAssets.map((asset) => {
              const Icon = ASSET_ICON[asset.kind];
              const downloadable = Boolean(asset.href);
              const content = (
                <>
                  <Icon className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
                  <span className="flex-1 truncate text-sm font-medium text-ink-700">
                    {asset.label}
                  </span>
                  {asset.kind === "video" && !asset.href && (
                    <span className="text-xs text-ink-400">Coming soon</span>
                  )}
                </>
              );

              return (
                <li key={asset.id}>
                  {downloadable ? (
                    <a
                      href={asset.href}
                      download
                      className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2.5 transition hover:border-primary-300 hover:bg-primary-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                    >
                      {content}
                      <Download className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="flex items-center gap-2 rounded-xl border border-dashed border-gray-200 bg-white/60 px-3 py-2.5">
                      {content}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Share */}
      <div className="mt-5">
        <h3 className="mb-2 text-sm font-semibold text-ink-800">Share to Sell</h3>
        <ShareActions
          share={{ url: productUrl, name: product.name, caption }}
        />
      </div>
    </section>
  );
}
