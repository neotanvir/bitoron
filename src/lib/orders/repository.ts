import type { AdminOrder, AdminOrderStatus } from "@/lib/admin/store/types";

/**
 * The order persistence boundary. Everything the app needs to read/write
 * orders goes through this interface, so the localStorage implementation
 * below can be swapped for an API/Prisma-backed one without touching any
 * provider, hook, checkout, or admin component.
 *
 * This is the single source of truth for orders across the storefront
 * (checkout writes) and the admin dashboard (reads + status updates).
 */
export interface OrderRepository {
  list(): AdminOrder[];
  getById(id: string): AdminOrder | null;
  getByOrderNumber(orderNumber: string): AdminOrder | null;
  /** Lists orders for a customer (by id) — used by the future order-history view. */
  listByCustomer(customerId: string): AdminOrder[];
  add(order: AdminOrder): void;
  updateStatus(id: string, status: AdminOrderStatus, updatedAt: string): void;
  remove(id: string): void;
}

const DEFAULT_STORAGE_KEY = "bitoron.orders.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** Runtime shape guard so malformed persisted data can't crash the app. */
function isOrderRecord(value: unknown): value is AdminOrder {
  if (typeof value !== "object" || value === null) return false;
  const order = value as Record<string, unknown>;
  return (
    typeof order.id === "string" &&
    typeof order.orderNumber === "string" &&
    Array.isArray(order.items)
  );
}

/**
 * localStorage-backed order repository. Safe during SSR (every method no-ops
 * or returns empty without `window`) and resilient to corrupt data. Mirrors
 * the proven cart-storage pattern.
 */
export function createLocalStorageOrderRepository(
  key: string = DEFAULT_STORAGE_KEY,
): OrderRepository {
  function read(): AdminOrder[] {
    if (!isBrowser()) return [];
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isOrderRecord);
    } catch {
      return [];
    }
  }

  function write(orders: AdminOrder[]): void {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(orders));
    } catch {
      // Quota exceeded or serialization failure — persistence is best-effort.
    }
  }

  return {
    list() {
      return read();
    },
    getById(id) {
      return read().find((order) => order.id === id) ?? null;
    },
    getByOrderNumber(orderNumber) {
      return read().find((order) => order.orderNumber === orderNumber) ?? null;
    },
    listByCustomer(customerId) {
      return read().filter((order) => order.customerId === customerId);
    },
    add(order) {
      const orders = read();
      // De-dupe by id (idempotent if the same order is saved twice).
      if (orders.some((existing) => existing.id === order.id)) return;
      write([order, ...orders]);
    },
    updateStatus(id, status, updatedAt) {
      const orders = read().map((order) =>
        order.id === id ? { ...order, status, updatedAt } : order,
      );
      write(orders);
    },
    remove(id) {
      write(read().filter((order) => order.id !== id));
    },
  };
}
