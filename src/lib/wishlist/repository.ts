import type { Product } from "@/lib/types";

/**
 * Persistence boundary for the wishlist. Everything the app needs to save or
 * restore wishlist entries goes through this interface, so the localStorage
 * implementation below can be swapped for an API/Prisma-backed one (tied to a
 * logged-in user) without touching any provider, hook, or component.
 *
 * Entries store the full `Product` snapshot (the same shape used by cards and
 * the detail page) so the wishlist page can render without a separate lookup —
 * and so historical wishlist items keep rendering even if a product is later
 * removed from the catalog.
 */
export interface WishlistEntry {
  /** The product id — also used as the wishlist entry id (one per product). */
  productId: string;
  /** When the item was wishlisted (ISO string). */
  addedAt: string;
  /** Product snapshot at the time of wishlisting. */
  product: Product;
}

export interface WishlistRepository {
  load(): WishlistEntry[];
  save(entries: WishlistEntry[]): void;
  clear(): void;
}

const DEFAULT_STORAGE_KEY = "bitoron.wishlist.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** Runtime shape guard so malformed persisted data can't crash the app. */
function isWishlistEntry(value: unknown): value is WishlistEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  if (typeof entry.productId !== "string" || typeof entry.addedAt !== "string") return false;
  const product = entry.product as Record<string, unknown> | undefined;
  return typeof product === "object" && product !== null && typeof product.id === "string";
}

/**
 * localStorage-backed wishlist repository. Safe during SSR (methods no-op
 * without `window`) and resilient to corrupt data — mirrors the cart pattern.
 */
export function createLocalStorageWishlistRepository(
  key: string = DEFAULT_STORAGE_KEY,
): WishlistRepository {
  return {
    load() {
      if (!isBrowser()) return [];
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(isWishlistEntry);
      } catch {
        return [];
      }
    },
    save(entries) {
      if (!isBrowser()) return;
      try {
        window.localStorage.setItem(key, JSON.stringify(entries));
      } catch {
        // Quota exceeded or serialization failure — best-effort persistence.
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
