"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import ProductPricing from "@/components/product-details/ProductPricing";
import DeliveryInfo from "@/components/product-details/DeliveryInfo";
import VariantSelector from "@/components/product-details/VariantSelector";

import QuantitySelector from "@/components/ui/QuantitySelector";
import ProductActions from "@/components/product-details/ProductActions";
import { useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";

import { useVariantSelection } from "@/components/product-details/VariantSelectionProvider";
import { MIN_QUANTITY, initialVariantSelections, resolveSelectedVariant } from "@/lib/productDetail";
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
 * Publishes the reseller's chosen selling price. Written by
 * `ResellerKitSection`, which renders the Kit below the fold rather than inside
 * this panel; both buy paths read it back at click time. Passing `undefined`
 * clears the entry.
 */
export function setSelectedSellingPrice(productId: string, price: number | undefined): void {
  if (price === undefined || price <= 0) sellingPriceValues.delete(productId);
  else sellingPriceValues.set(productId, price);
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
 * Client orchestrator for the buy box. Owns the quantity state and composes the
 * purchase flow in the familiar vertical order: pricing → variants → stock &
 * delivery → quantity → coupon → Buy Now / Add to Cart / Wishlist / Share.
 *
 * The Reseller Kit and its Facebook Caption editor used to sit inside this
 * panel; they now render below the Description in `ResellerKitSection`. The
 * reseller's selling price still reaches the buy paths through the module-level
 * store below (`setSelectedSellingPrice` / `getSelectedSellingPrice`).
 *
 * Variant selection is read from `VariantSelectionProvider` when present, so the
 * gallery can lead with the selected variant's image.
 *
 * Adds the selected quantity to the cart via the cart provider. Derived money
 * values come from the pure helpers in `@/lib/productDetail`.
 */
export default function PurchasePanel({ product, productUrl, deliveryCharges }: PurchasePanelProps) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(MIN_QUANTITY);
  // Variant choice lives in the shared provider when one is mounted, so the
  // gallery can react to it. Falls back to local state (and the previous
  // empty-selection default) when rendered outside a provider.
  const sharedSelection = useVariantSelection();
  const [localSelections, setLocalSelections] = useState<Record<string, string>>(() =>
    initialVariantSelections(product.content.variants),
  );
  const selections = sharedSelection ? sharedSelection.selections : localSelections;
  const setSelections = sharedSelection ? sharedSelection.setSelections : setLocalSelections;
  const { addItem, openCart } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const canSeeResellerInfo = useCanSeeResellerInfo();

  // Publishes to MobilePurchaseBar (see the module-level store above) so its
  // sticky Add to Cart / Buy Now buttons use the same quantity selected here.
  useEffect(() => {
    setSelectedQuantity(product.id, quantity);
  }, [product.id, quantity]);
  // The selected variant is derived from the same groups/selections the
  // VariantSelector renders — including its default (first option), so the
  // mobile bar can never add a different line than this panel would.
  useEffect(() => {
    variantValues.set(product.id, resolveSelectedVariant(product.content.variants, selections));
  }, [product.id, product.content.variants, selections]);
  useEffect(() => () => clearSelectedQuantity(product.id), [product.id]);

  function handleAddToCart() {
    // Read at click time from the module store the relocated ResellerKitSection
    // publishes into — no reactive plumbing needed for a click-only value.
    const customPrice = canSeeResellerInfo ? getSelectedSellingPrice(product.id) : undefined;
    addItem(product, quantity, customPrice, variantValues.get(product.id));
    openCart();
  }

  function handleBuyNow() {
    // Read at click time from the module store the relocated ResellerKitSection
    // publishes into — no reactive plumbing needed for a click-only value.
    const customPrice = canSeeResellerInfo ? getSelectedSellingPrice(product.id) : undefined;
    addItem(product, quantity, customPrice, variantValues.get(product.id));
    // Client-side navigation keeps the CartProvider mounted, so the item just
    // added is guaranteed to be in the cart when checkout renders. A full
    // `window.location` reload would race the provider's persist effect and
    // could drop the item.
    router.push("/checkout");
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
          onChange={(groupId, optionId) => setSelections({ ...selections, [groupId]: optionId })}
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

      {/* The Reseller Kit and its Facebook Caption editor now render below the
          Description, in ResellerKitSection — see that file for the two
          technical adjustments the move required. */}

      <ProductActions
        inStock={product.inStock}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        wishlisted={wishlisted}
        onToggleWishlist={() => toggleWishlist(product)}
        share={{
          url: productUrl,
          name: product.name,
          // Only resellers/admins get the marketing caption pre-filled. The
          // seed caption is used here because the editable copy moved to
          // ResellerKitSection with the Kit; that section's own share action
          // still uses the live edited text.
          caption: canSeeResellerInfo ? product.content.reseller.facebookCaption : undefined,
        }}
      />

    </div>
  );
}
