"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import ResellerKitPanel from "@/components/product-details/ResellerKitPanel";
import { setSelectedSellingPrice } from "@/components/product-details/PurchasePanel";
import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";
import type { ProductDetail } from "@/lib/productDetail";

interface ResellerKitSectionProps {
  product: ProductDetail;
  productUrl: string;
}

/**
 * The Reseller Kit in its own below-the-fold section, between the Description
 * tabs and Related Products.
 *
 * It previously lived inside `PurchasePanel` (the sticky right column). Two
 * technical adjustments were required by the move, and nothing else about the
 * Kit changed:
 *
 *  1. The editable Facebook Caption moved with it. The Kit's share action uses
 *     the live caption text, so splitting the pair across the page would have
 *     broken that link; keeping them together preserves the behaviour exactly
 *     and keeps all reseller content contiguous.
 *  2. The reseller's chosen selling price now reaches the buy box through the
 *     module-level store `PurchasePanel` already maintains for
 *     `MobilePurchaseBar` (`setSelectedSellingPrice` / `getSelectedSellingPrice`),
 *     rather than a parent callback. The panel reads it at click time, so no
 *     reactive plumbing is needed.
 */
export default function ResellerKitSection({ product, productUrl }: ResellerKitSectionProps) {
  const canSeeResellerInfo = useCanSeeResellerInfo();
  const [caption, setCaption] = useState(product.content.reseller.facebookCaption);
  const [captionCopied, setCaptionCopied] = useState(false);

  // Clear the published price when leaving the product, matching the cleanup
  // PurchasePanel already does for quantity/variant.
  useEffect(() => () => setSelectedSellingPrice(product.id, undefined), [product.id]);

  async function handleCopyCaption() {
    try {
      await navigator.clipboard.writeText(caption);
      setCaptionCopied(true);
      setTimeout(() => setCaptionCopied(false), 2000);
    } catch {
      // Clipboard can be unavailable (permissions/insecure context); the
      // textarea is still selectable, so failing quietly is correct here.
    }
  }

  if (!canSeeResellerInfo) return null;

  return (
    <section aria-labelledby="reseller-kit-heading" className="flex flex-col gap-4">
      <h2 id="reseller-kit-heading" className="sr-only">
        Reseller Kit
      </h2>

      <ResellerKitPanel
        product={product}
        productUrl={productUrl}
        suggestedPrice={product.content.reseller.suggestedPrice}
        caption={caption}
        marketingAssets={product.content.reseller.marketingAssets}
        onSellingPriceChange={(price) => setSelectedSellingPrice(product.id, price)}
      />

      <div className="rounded-2xl border border-gray-100 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-800">Facebook Caption</h3>
          <button
            type="button"
            onClick={handleCopyCaption}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {captionCopied ? (
              <>
                <Check className="size-3.5" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="size-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>
        <textarea
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          rows={5}
          className="mt-2 w-full resize-y rounded-xl border border-gray-200 bg-white p-3 text-sm leading-relaxed text-ink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          aria-label="Editable Facebook caption"
        />
      </div>
    </section>
  );
}
