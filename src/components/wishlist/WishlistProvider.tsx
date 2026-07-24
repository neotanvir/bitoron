"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createLocalStorageWishlistRepository,
  type WishlistEntry,
  type WishlistRepository,
} from "@/lib/wishlist/repository";
import type { Product } from "@/lib/types";

interface WishlistContextValue {
  /** Wishlisted product ids — O(1) lookup for the heart toggle state. */
  ids: Set<string>;
  /** Full entries (product snapshot + addedAt) for the wishlist page. */
  entries: WishlistEntry[];
  count: number;
  /** True once the persisted wishlist has loaded on the client. */
  hydrated: boolean;
  isWishlisted: (productId: string) => boolean;
  toggle: (product: Product) => void;
  add: (product: Product) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

/**
 * App-wide wishlist store. Mirrors the cart provider pattern: hydrates from
 * `localStorage` after mount (SSR-safe — server and first client render both
 * start empty), persists on change, and exposes simple actions. Components
 * never touch `localStorage` directly.
 *
 * Backed by the injectable `WishlistRepository`; swapping for a server/user-
 * scoped implementation requires no component changes.
 */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const repoRef = useRef<WishlistRepository>(createLocalStorageWishlistRepository());
  const [entries, setEntries] = useState<WishlistEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setEntries(repoRef.current.load());
    setHydrated(true);
  }, []);

  // Persist on change, but only after the initial hydration.
  useEffect(() => {
    if (!hydrated) return;
    repoRef.current.save(entries);
  }, [entries, hydrated]);

  const add = useCallback((product: Product) => {
    setEntries((prev) =>
      prev.some((entry) => entry.productId === product.id)
        ? prev
        : [{ productId: product.id, addedAt: new Date().toISOString(), product }, ...prev],
    );
  }, []);

  const remove = useCallback((productId: string) => {
    setEntries((prev) => prev.filter((entry) => entry.productId !== productId));
  }, []);

  const toggle = useCallback((product: Product) => {
    setEntries((prev) =>
      prev.some((entry) => entry.productId === product.id)
        ? prev.filter((entry) => entry.productId !== product.id)
        : [{ productId: product.id, addedAt: new Date().toISOString(), product }, ...prev],
    );
  }, []);

  const clear = useCallback(() => setEntries([]), []);

  const value = useMemo<WishlistContextValue>(() => {
    const ids = new Set(entries.map((entry) => entry.productId));
    return {
      ids,
      entries,
      count: entries.length,
      hydrated,
      isWishlisted: (productId: string) => ids.has(productId),
      toggle,
      add,
      remove,
      clear,
    };
  }, [entries, hydrated, toggle, add, remove, clear]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

/** Access the shared wishlist store. Throws if used outside the provider. */
export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within <WishlistProvider>.");
  }
  return context;
}
