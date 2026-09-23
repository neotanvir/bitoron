"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ShoppingBag, X } from "lucide-react";
import Button from "@/components/ui/Button";
import CartLineItem from "@/components/cart/CartLineItem";
import CartSummary from "@/components/cart/CartSummary";
import EmptyCart from "@/components/cart/EmptyCart";
import { useCart } from "@/components/cart/CartProvider";
import {
  validateCartInventoryAction,
  type CartInventoryIssue,
} from "@/app/actions/storefront/checkoutActions";

export default function CartDrawerPanel() {
  const { items, totals, isEmpty, isOpen, closeCart, updateQuantity, removeItem } = useCart();
  const [issues, setIssues] = useState<CartInventoryIssue[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") closeCart();
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, closeCart]);

  useEffect(() => {
    if (!isOpen || items.length === 0) {
      setIssues([]);
      return;
    }
    let isMounted = true;
    validateCartInventoryAction(
      items.map((i) => ({ productId: i.product.id, variantId: i.product.variantId ?? null, quantity: i.quantity }))
    )
      .then((res) => {
        if (isMounted && res.success) {
          setIssues(res.issues);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [isOpen, items]);

  if (!isOpen) return null;

  const hasStockIssues = issues.length > 0;

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={closeCart}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-ink-900">
            <ShoppingBag className="size-5 text-primary-600" aria-hidden="true" />
            Your Cart
            {totals.itemCount > 0 && (
              <span className="text-sm font-medium text-ink-400">
                ({totals.itemCount})
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close cart"
            className="flex size-9 items-center justify-center rounded-full text-ink-500 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {isEmpty ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyCart onBrowse={closeCart} className="border-0" />
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {hasStockIssues && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="flex items-center gap-1.5 font-bold text-amber-950">
                    <AlertTriangle className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
                    <span>Stock Availability Changed</span>
                  </div>
                  <ul className="mt-1.5 flex flex-col gap-1 text-amber-850">
                    {issues.map((issue) => (
                      <li key={issue.productId || issue.productName}>
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 font-medium text-amber-900">
                    Please update your cart before proceeding to checkout.
                  </p>
                </div>
              )}

              <ul className="flex flex-col gap-5">
                {items.map((item) => (
                  <li key={item.product.id + (item.product.variantId ? `::${item.product.variantId}` : "")}>
                    <CartLineItem
                      item={item}
                      compact
                      onQuantityChange={(quantity) =>
                        updateQuantity(item.product.id, quantity, item.product.variantId)
                      }
                      onRemove={() => removeItem(item.product.id, item.product.variantId)}
                      onNavigate={closeCart}
                    />
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-gray-100 px-5 py-4">
              <CartSummary totals={totals} />
              <Button href="/cart" onClick={closeCart} size="lg" className="mt-4 w-full">
                View Cart
              </Button>
              <Button
                href={hasStockIssues ? undefined : "/checkout"}
                disabled={hasStockIssues}
                onClick={hasStockIssues ? undefined : closeCart}
                variant="outline"
                size="lg"
                className="mt-2 w-full"
              >
                {hasStockIssues ? "Please Update Cart" : "Checkout"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

