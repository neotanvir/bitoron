"use client";

import Link from "next/link";
import Button from "@/components/ui/Button";
import ProductCard from "@/components/home/ProductCard";
import SectionHeading from "@/components/ui/SectionHeading";
import CartLineItem from "@/components/cart/CartLineItem";
import CartSummary from "@/components/cart/CartSummary";
import EmptyCart from "@/components/cart/EmptyCart";
import { useCart } from "@/components/cart/CartProvider";
import type { Product } from "@/lib/types";
import { useToast } from "@/components/ui/ToastProvider";

const RECOMMENDATION_LIMIT = 4;

interface CartViewProps {
  recommendations?: Product[];
}

export default function CartView({ recommendations = [] }: CartViewProps) {
  const { items, totals, isEmpty, updateQuantity, removeItem, clear } = useCart();
  const { success } = useToast();

  const inCartIds = new Set(items.map((item) => item.product.id));
  const filteredRecs = recommendations
    .filter((product) => !inCartIds.has(product.id))
    .slice(0, RECOMMENDATION_LIMIT);

  return (
    <div className="flex flex-col gap-12">
      {isEmpty ? (
        <EmptyCart />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-ink-500">
                {totals.lineCount} {totals.lineCount === 1 ? "product" : "products"} in your cart
              </p>
              <button
                type="button"
                onClick={() => {
                  clear();
                  success("Cart cleared successfully");
                }}
                className="text-xs font-semibold text-ink-500 hover:text-accent-500"
              >
                Clear cart
              </button>
            </div>

            <ul className="flex flex-col divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white">
              {items.map((item) => (
                <li key={item.product.id} className="p-4 sm:p-5">
                  <CartLineItem
                    item={item}
                    onQuantityChange={(quantity) => updateQuantity(item.product.id, quantity)}
                    onRemove={() => {
                      removeItem(item.product.id);
                      success(`Removed "${item.product.name}" from cart`);
                    }}
                  />
                </li>
              ))}
            </ul>
          </div>

          <aside className="lg:sticky lg:top-6 lg:h-fit">
            <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-5">
              <CartSummary totals={totals} />

              <Button type="button" size="lg" href="/checkout" className="w-full">
                Proceed to Checkout
              </Button>

              <Link
                href="/products"
                className="text-center text-sm font-semibold text-primary-600 hover:text-primary-700"
              >
                Continue Shopping
              </Link>
            </div>
          </aside>
        </div>
      )}

      {filteredRecs.length > 0 && (
        <section aria-labelledby="cart-recommendations-heading">
          <SectionHeading title="You may also like" className="mb-6" />
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {filteredRecs.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} showDetails className="h-full" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
