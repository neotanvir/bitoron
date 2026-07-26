import type { AdminState } from "./types";

/**
 * localStorage persistence for the admin store. SSR-safe (no-ops off the
 * browser) and defensive: a version bump or a corrupt/mismatched payload falls
 * back to reseeding rather than throwing. Mirrors the cart/auth storage pattern.
 */

// v3: added `resellers`, `coupons`, and `media` to the state shape. Bumping
// the key cleanly ignores any older payload rather than hydrating a partial
// state (which would leave the new slices undefined and crash the admin UI —
// this is exactly the bug that broke `/admin/resellers` for returning admins).
const STORAGE_KEY = "bitoron.admin.v4";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/**
 * The array-typed slices the persisted state MUST contain. Validating against
 * this list (rather than hardcoding each check inline) means adding a new slice
 * only requires appending here — a stale payload missing any slice is rejected
 * and the store re-seeds instead of crashing on `undefined`.
 */
const REQUIRED_ARRAY_SLICES = [
  "products",
  "categories",
  "brands",
  "users",
  "orders",
  "resellers",
  "coupons",
  "media",
  "commissionRules",
  "walletTransactions",
  "withdrawals",
] as const;

/** Cheap structural check so a stale/partial payload can't crash the app. */
function isAdminState(value: unknown): value is AdminState {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return (
    REQUIRED_ARRAY_SLICES.every((key) => Array.isArray(state[key])) &&
    typeof state.homepage === "object" &&
    state.homepage !== null &&
    typeof state.settings === "object" &&
    state.settings !== null
  );
}

export function loadState(): AdminState | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isAdminState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveState(state: AdminState): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota/serialization failures are non-fatal — the in-memory state stands.
  }
}

export function clearState(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing actionable if removal fails.
  }
}
