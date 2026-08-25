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
import type { Product } from "@/lib/types";
import {
  addItem as addItemOp,
  calculateTotals,
  clearItems,
  createLocalStorageCartStorage,
  removeItem as removeItemOp,
  toCartProduct,
  updateItemQuantity as updateItemQuantityOp,
  type CartItem,
  type CartTotals,
  type SelectedCartVariant,
} from "@/lib/cart";

interface CartContextValue {
  items: CartItem[];
  totals: CartTotals;
  isEmpty: boolean;
  isOpen: boolean;
  /** True once the persisted cart has been loaded on the client. Lets pages avoid an empty-state flash during hydration. */
  hydrated: boolean;
  addItem: (
    product: Product,
    quantity?: number,
    resellerSellingPrice?: number,
    variant?: SelectedCartVariant,
  ) => void;
  removeItem: (productId: string, variantId?: string) => void;
  updateQuantity: (productId: string, quantity: number, variantId?: string) => void;
  clear: () => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * App-wide cart state. Business logic lives in `@/lib/cart`; this provider is
 * only the React binding — it hydrates from and persists to the injected
 * storage adapter and exposes actions. The adapter is the single seam to swap
 * for a server/Prisma-backed cart later.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const storageRef = useRef(createLocalStorageCartStorage());
  const [items, setItems] = useState<CartItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  // Load persisted cart once, after mount, so server and first client render
  // both start from an empty cart (no hydration mismatch).
  useEffect(() => {
    setItems(storageRef.current.load());
    setHydrated(true);
  }, []);

  // Persist on change, but only after the initial load has run.
  useEffect(() => {
    if (!hydrated) return;
    storageRef.current.save(items);
  }, [items, hydrated]);

  const addItem = useCallback(
    (product: Product, quantity: number = 1, resellerSellingPrice?: number, variant?: SelectedCartVariant) => {
      setItems((prev) => {
        const next = addItemOp(prev, toCartProduct(product, resellerSellingPrice, variant), quantity);
        if (hydrated) {
          storageRef.current.save(next);
        }
        return next;
      });
    },
    [hydrated],
  );

  const removeItem = useCallback(
    (productId: string, variantId?: string) => {
      setItems((prev) => {
        const next = removeItemOp(prev, productId, variantId);
        if (hydrated) {
          storageRef.current.save(next);
        }
        return next;
      });
    },
    [hydrated],
  );

  const updateQuantity = useCallback(
    (productId: string, quantity: number, variantId?: string) => {
      setItems((prev) => {
        const next = updateItemQuantityOp(prev, productId, quantity, variantId);
        if (hydrated) {
          storageRef.current.save(next);
        }
        return next;
      });
    },
    [hydrated],
  );

  const clear = useCallback(() => {
    setItems(() => {
      const next = clearItems();
      if (hydrated) {
        storageRef.current.save(next);
      }
      return next;
    });
  }, [hydrated]);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const totals = useMemo(() => calculateTotals(items), [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totals,
      isEmpty: items.length === 0,
      isOpen,
      hydrated,
      addItem,
      removeItem,
      updateQuantity,
      clear,
      openCart,
      closeCart,
    }),
    [items, totals, isOpen, hydrated, addItem, removeItem, updateQuantity, clear, openCart, closeCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
