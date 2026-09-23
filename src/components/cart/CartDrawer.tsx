"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";

/**
 * The drawer's markup, its line items, summary, empty state and the
 * inventory-validation round trip are worth nothing until the cart is
 * actually opened — but they shipped in the first load on every page,
 * competing with the hero image for bandwidth on mobile.
 *
 * The panel is now a separate chunk: mounted the first time the cart opens,
 * and prefetched during idle time so opening it still feels instant.
 */
const CartDrawerPanel = dynamic(() => import("@/components/cart/CartDrawerPanel"), {
  ssr: false,
});

export default function CartDrawer() {
  const { isOpen } = useCart();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (isOpen) setMounted(true);
  }, [isOpen]);

  // Warm the chunk once the page is idle — never before the load event, so
  // it cannot climb back onto the critical path it was moved off.
  useEffect(() => {
    if (mounted) return;
    let cancelled = false;
    const warm = () => {
      if (!cancelled) void import("@/components/cart/CartDrawerPanel").catch(() => {});
    };
    const schedule = () => {
      const idle = (window as Window & {
        requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
      }).requestIdleCallback;
      if (typeof idle === "function") idle(warm, { timeout: 4000 });
      else window.setTimeout(warm, 2000);
    };

    if (document.readyState === "complete") {
      schedule();
      return () => {
        cancelled = true;
      };
    }
    window.addEventListener("load", schedule, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", schedule);
    };
  }, [mounted]);

  if (!mounted) return null;
  return <CartDrawerPanel />;
}
