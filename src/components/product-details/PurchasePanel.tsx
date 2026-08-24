"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check } from "lucide-react";
import ProductPricing from "@/components/product-details/ProductPricing";
import DeliveryInfo from "@/components/product-details/DeliveryInfo";
import VariantSelector from "@/components/product-details/VariantSelector";
import ResellerKitPanel from "@/components/product-details/ResellerKitPanel";
import QuantitySelector from "@/components/ui/QuantitySelector";
import ProductActions from "@/components/product-details/ProductActions";
import { useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";
import { useToast } from "@/components/ui/ToastProvider";
import { MIN_QUANTITY, resolveSelectedVariant } from "@/lib/productDetail";
import type { ProductDetail, ResolvedVariantSelection } from "@/lib/productDetail";

import type { DeliveryCharges } from "@/lib/delivery";

interface PurchasePanelProps {
  product: ProductDetail;
  /** Absolute product URL for share actions (server-derived). */
  productUrl: string;
  deliveryCharges?: DeliveryCharges;
}

/**
 * Shares the customer's selected quantity with `MobilePurchaseBar` — a
 * sibling client component rendered independently by the server-rendered
 * product page, not a child of this one, so there's no prop path between
 * them. A tiny module-scoped pub/sub keyed by product id is the smallest
 * fix that doesn't require lifting state into the page itself. Entries are
 * cleared on unmount so this never grows unbounded across a long SPA
 * session that visits many product pages.
 */
type QuantityListener = (quantity: number) => void;
const quantityListeners = new Map<string, Set<QuantityListener>>();
const quantityValues = new Map<string, number>();
const sellingPriceValues = new Map<string, number>();
const variantValues = new Map<string, ResolvedVariantSelection | undefined>();

export function getSelectedQuantity(productId: string, fallback: number): number {
  return quantityValues.get(productId) ?? fallback;
}

export function getSelectedSellingPrice(productId: string): number | undefined {
  return sellingPriceValues.get(productId);
}

/**
 * The DB-backed variant currently selected in this panel's VariantSelector
 * (undefined when the product has no DB variants or the shown groups are
 * authored display content that can't resolve to one) — consumed by
 * `MobilePurchaseBar` so both buy paths add the exact same line.
 */
export function getSelectedVariant(productId: string): ResolvedVariantSelection | undefined {
  return variantValues.get(productId);
}

export function subscribeSelectedQuantity(productId: string, listener: QuantityListener): () => void {
  let listeners = quantityListeners.get(productId);
  if (!listeners) {
    listeners = new Set();
    quantityListeners.set(productId, listeners);
  }
  listeners.add(listener);
  return () => listeners!.delete(listener);
}

function setSelectedQuantity(productId: string, quantity: number): void {
  quantityValues.set(productId, quantity);
  quantityListeners.get(productId)?.forEach((listener) => listener(quantity));
}

function clearSelectedQuantity(productId: string): void {
  quantityValues.delete(productId);
  quantityListeners.delete(productId);
  sellingPriceValues.delete(productId);
  variantValues.delete(productId);
}

/**
 * Client orchestrator for the buy box. Owns the quantity and variant-selection
 * state and composes the purchase flow in the familiar vertical order:
 * pricing → variants → stock & delivery → quantity → coupon → reseller kit →
 * Buy Now / Add to Cart / Wishlist / Share → Facebook Caption (reseller-only,
 * placed after Buy Now rather than inside the kit so it doesn't crowd it).
 *
 * Adds the selected quantity to the cart via the cart provider. Derived money
 * values come from the pure helpers in `@/lib/productDetail`.
 */
export default function PurchasePanel({ product, productUrl, deliveryCharges }: PurchasePanelProps) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(MIN_QUANTITY);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const { addItem, openCart } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const canSeeResellerInfo = useCanSeeResellerInfo();
  const [resellerSellingPrice, setResellerSellingPrice] = useState<number | undefined>(undefined);
  const [caption, setCaption] = useState(product.content.reseller.facebookCaption);
  const [captionCopied, setCaptionCopied] = useState(false);
  const { success: toastSuccess, error: toastError } = useToast();

  // Publishes to MobilePurchaseBar (see the module-level store above) so its
  // sticky Add to Cart / Buy Now buttons use the same quantity selected here.
  useEffect(() => {
    setSelectedQuantity(product.id, quantity);
  }, [product.id, quantity]);
  useEffect(() => {
    if (resellerSellingPrice && resellerSellingPrice > 0) {
      sellingPriceValues.set(product.id, resellerSellingPrice);
    }
  }, [product.id, resellerSellingPrice]);
  // The selected variant is derived from the same groups/selections the
  // VariantSelector renders — including its default (first option), so the
  // mobile bar can never add a different line than this panel would.
  useEffect(() => {
    variantValues.set(product.id, resolveSelectedVariant(product.content.variants, selections));
  }, [product.id, product.content.variants, selections]);
  useEffect(() => () => clearSelectedQuantity(product.id), [product.id]);

  function handleAddToCart() {
    const customPrice = canSeeResellerInfo ? resellerSellingPrice : undefined;
    addItem(product, quantity, customPrice, variantValues.get(product.id));
    openCart();
  }

  function handleBuyNow() {
    const customPrice = canSeeResellerInfo ? resellerSellingPrice : undefined;
    addItem(product, quantity, customPrice, variantValues.get(product.id));
    // Client-side navigation keeps the CartProvider mounted, so the item just
    // added is guaranteed to be in the cart when checkout renders. A full
    // `window.location` reload would race the provider's persist effect and
    // could drop the item.
    router.push("/checkout");
  }

  async function handleCopyCaption() {
    try {
      await navigator.clipboard.writeText(caption);
      setCaptionCopied(true);
      toastSuccess("Facebook marketing caption copied to clipboard!");
      window.setTimeout(() => setCaptionCopied(false), 1800);
    } catch {
      setCaptionCopied(false);
      toastError("Failed to copy caption to clipboard");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ProductPricing
        price={product.price}
        originalPrice={product.originalPrice}
        discountPercent={product.discountPercent}
      />

      {product.content.variants.length > 0 && (
        <VariantSelector
          groups={product.content.variants}
          selections={selections}
          onChange={(groupId, optionId) =>
            setSelections((prev) => ({ ...prev, [groupId]: optionId }))
          }
        />
      )}

      <DeliveryInfo
        delivery={product.content.delivery}
        inStock={product.inStock}
        stock={product.stock}
        deliveryCharges={deliveryCharges}
      />

      <QuantitySelector
        quantity={quantity}
        onChange={setQuantity}
        disabled={!product.inStock}
      />

      {canSeeResellerInfo && (
        <ResellerKitPanel
          product={product}
          productUrl={productUrl}
          suggestedPrice={product.content.reseller.suggestedPrice}
          caption={caption}
          marketingAssets={product.content.reseller.marketingAssets}
          onSellingPriceChange={setResellerSellingPrice}
        />
      )}

      <ProductActions
        inStock={product.inStock}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        wishlisted={wishlisted}
        onToggleWishlist={() => toggleWishlist(product)}
        share={{
          url: productUrl,
          name: product.name,
          // Only resellers/admins get the marketing caption pre-filled.
          caption: canSeeResellerInfo ? caption : undefined,
        }}
      />

      {/* Facebook Caption — after Buy Now, before Description (which follows
          in ProductTabs below the fold), so it doesn't crowd the Reseller Kit. */}
      {canSeeResellerInfo && (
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
      )}
    </div>
  );
}
