import type { CartItem } from "./types";

/**
 * Persistence boundary for the cart. Everything the app needs to save/restore
 * a cart goes through this interface, so the localStorage implementation below
 * can later be swapped for an API/Prisma-backed one (e.g. a server cart tied to
 * an authenticated user) without touching the provider or UI.
 */
export interface CartStorage {
  load(): CartItem[];
  save(items: CartItem[]): void;
  clear(): void;
}

const DEFAULT_STORAGE_KEY = "bitoron.cart.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** Narrow runtime validation so malformed persisted data can't crash the app. */
function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  if (typeof item.quantity !== "number") return false;
  const product = item.product as Record<string, unknown> | undefined;
  if (typeof product !== "object" || product === null) return false;
  // `image` is required: carts persisted before thumbnails were captured would
  // otherwise pass an undefined `src` to the image component at render time.
  return (
    typeof product.id === "string" &&
    typeof product.price === "number" &&
    typeof product.image === "string"
  );
}

/**
 * localStorage-backed cart storage. Safe to construct during SSR — every
 * method no-ops (or returns an empty cart) when `window` is unavailable, and
 * all access is wrapped so quota/serialization errors never bubble up.
 */
export function createLocalStorageCartStorage(
  key: string = DEFAULT_STORAGE_KEY,
): CartStorage {
  return {
    load() {
      if (!isBrowser()) return [];
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(isCartItem);
      } catch {
        // Corrupt or unreadable storage — start from an empty cart.
        return [];
      }
    },
    save(items) {
      if (!isBrowser()) return;
      try {
        window.localStorage.setItem(key, JSON.stringify(items));
      } catch {
        // Quota exceeded or serialization failure — persistence is best-effort.
      }
    },
    clear() {
      if (!isBrowser()) return;
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Nothing actionable if removal fails.
      }
    },
  };
}
