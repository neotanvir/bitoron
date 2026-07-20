import type { PlacedOrder } from "./types";

/**
 * Persistence boundary for the most recently placed order. Uses sessionStorage
 * so the success page can render the confirmation after a client-side
 * navigation, without a backend. Swap this adapter for an API/Prisma-backed
 * order lookup later without touching the success UI.
 */
export interface OrderStorage {
  saveLast(order: PlacedOrder): void;
  loadLast(): PlacedOrder | null;
  clearLast(): void;
}

const DEFAULT_STORAGE_KEY = "bitoron.lastOrder.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
}

function isPlacedOrder(value: unknown): value is PlacedOrder {
  if (typeof value !== "object" || value === null) return false;
  const order = value as Record<string, unknown>;
  return typeof order.orderNumber === "string" && Array.isArray(order.items);
}

export function createSessionOrderStorage(
  key: string = DEFAULT_STORAGE_KEY,
): OrderStorage {
  return {
    saveLast(order) {
      if (!isBrowser()) return;
      try {
        window.sessionStorage.setItem(key, JSON.stringify(order));
      } catch {
        // Best-effort persistence — ignore quota/serialization failures.
      }
    },
    loadLast() {
      if (!isBrowser()) return null;
      try {
        const raw = window.sessionStorage.getItem(key);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        return isPlacedOrder(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    clearLast() {
      if (!isBrowser()) return;
      try {
        window.sessionStorage.removeItem(key);
      } catch {
        // Nothing actionable if removal fails.
      }
    },
  };
}
