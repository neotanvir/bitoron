"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ProductPricing from "@/components/product-details/ProductPricing";
import DeliveryInfo from "@/components/product-details/DeliveryInfo";
import VariantSelector from "@/components/product-details/VariantSelector";
import CouponPromo from "@/components/product-details/CouponPromo";
import ResellerKitPanel from "@/components/product-details/ResellerKitPanel";
import QuantitySelector from "@/components/ui/QuantitySelector";
import ProductActions from "@/components/product-details/ProductActions";
import { useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";
import { MIN_QUANTITY } from "@/lib/productDetail";
import type { ProductDetail } from "@/lib/productDetail";

interface PurchasePanelProps {
  product: ProductDetail;
  /** Absolute product URL for share actions (server-derived). */
  productUrl: string;
}

/**
 * Client orchestrator for the buy box. Owns the quantity and variant-selection
 * state and composes the purchase flow in the familiar vertical order:
 * pricing → variants → stock & delivery → quantity → coupon → reseller profit →
 * Buy Now / Add to Cart / Wishlist / Share.
 *
 * Adds the selected quantity to the cart via the cart provider. Derived money
 * values come from the pure helpers in `@/lib/productDetail`.
 */
export default function PurchasePanel({ product, productUrl }: PurchasePanelProps) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(MIN_QUANTITY);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const { addItem, openCart } = useCart();
  const { isWishlisted, toggle: toggleWishlist } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const canSeeResellerInfo = useCanSeeResellerInfo();

  // Derive a deterministic coupon code per product (presentational only).
  const couponCode = useMemo(
    () => `BITORON${product.id.slice(0, 4).toUpperCase().replace(/-/g, "")}`,
    [product.id],
  );

  function handleAddToCart() {
    addItem(product, quantity);
    openCart();
  }

  function handleBuyNow() {
    addItem(product, quantity);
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
          onChange={(groupId, optionId) =>
            setSelections((prev) => ({ ...prev, [groupId]: optionId }))
          }
        />
      )}

      <DeliveryInfo
        delivery={product.content.delivery}
        inStock={product.inStock}
        stock={product.stock}
      />

      <QuantitySelector
        quantity={quantity}
        onChange={setQuantity}
        disabled={!product.inStock}
      />

      <CouponPromo
        code={couponCode}
        description="Use this code at checkout for a special discount"
      />

      {canSeeResellerInfo && (
        <ResellerKitPanel
          product={product}
          productUrl={productUrl}
          suggestedPrice={product.content.reseller.suggestedPrice}
          facebookCaption={product.content.reseller.facebookCaption}
          marketingAssets={product.content.reseller.marketingAssets}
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
          caption: canSeeResellerInfo ? product.content.reseller.facebookCaption : undefined,
        }}
      />
    </div>
  );
}
