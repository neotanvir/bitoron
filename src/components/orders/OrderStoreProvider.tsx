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
  createLocalStorageOrderRepository,
  type OrderRepository,
} from "../../lib/orders/repository";
import type { AdminOrder, AdminOrderStatus } from "@/lib/admin/store/types";

interface OrderStoreContextValue {
  orders: AdminOrder[];
  /** True once the persisted store has loaded on the client. */
  hydrated: boolean;
  getById: (id: string) => AdminOrder | null;
  getByOrderNumber: (orderNumber: string) => AdminOrder | null;
  listByCustomer: (customerId: string) => AdminOrder[];
  add: (order: AdminOrder) => void;
  updateStatus: (id: string, status: AdminOrderStatus) => void;
  remove: (id: string) => void;
}

const OrderStoreContext = createContext<OrderStoreContextValue | null>(null);

/**
 * App-wide order store — the single source of truth for orders.
 *
 * Mounted at the root layout so it is available to BOTH the storefront
 * (checkout writes here) and the admin dashboard (reads + status updates here).
 * Backed by `localStorage` via the injectable `OrderRepository`; swapping in a
 * server/Prisma-backed repository requires no component changes.
 *
 * Server render and the first client render both start from an empty list (no
 * hydration mismatch); the persisted list loads after mount.
 */
export function OrderStoreProvider({ children }: { children: ReactNode }) {
  const repoRef = useRef<OrderRepository>(createLocalStorageOrderRepository());
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setOrders(repoRef.current.list());
    setHydrated(true);
  }, []);

  // Keep multiple tabs in sync (e.g. customer checks out in one tab, admin
  // open in another).
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === "bitoron.orders.v1") {
        setOrders(repoRef.current.list());
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const add = useCallback((order: AdminOrder) => {
    repoRef.current.add(order);
    setOrders(repoRef.current.list());
  }, []);

  const updateStatus = useCallback((id: string, status: AdminOrderStatus) => {
    repoRef.current.updateStatus(id, status, new Date().toISOString());
    setOrders(repoRef.current.list());
  }, []);

  const remove = useCallback((id: string) => {
    repoRef.current.remove(id);
    setOrders(repoRef.current.list());
  }, []);

  const value = useMemo<OrderStoreContextValue>(
    () => ({
      orders,
      hydrated,
      getById: (id) => orders.find((order) => order.id === id) ?? null,
      getByOrderNumber: (n) => orders.find((order) => order.orderNumber === n) ?? null,
      listByCustomer: (customerId) =>
        orders.filter((order) => order.customerId === customerId),
      add,
      updateStatus,
      remove,
    }),
    [orders, hydrated, add, updateStatus, remove],
  );

  return (
    <OrderStoreContext.Provider value={value}>{children}</OrderStoreContext.Provider>
  );
}

/** Access the shared order store. Throws if used outside the provider. */
export function useOrderStore(): OrderStoreContextValue {
  const context = useContext(OrderStoreContext);
  if (!context) {
    throw new Error("useOrderStore must be used within <OrderStoreProvider>.");
  }
  return context;
}
