import type { AdminState } from "./types";

/**
 * localStorage persistence for the admin store. SSR-safe (no-ops off the
 * browser) and defensive: a version bump or a corrupt/mismatched payload falls
 * back to reseeding rather than throwing. Mirrors the cart/auth storage pattern.
 */

// v2: added `orders` to the state shape. Bumping the key cleanly ignores any
// v1 payload rather than trying to migrate a partial state.
const STORAGE_KEY = "bitoron.admin.v2";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

/** Cheap structural check so a stale/partial payload can't crash the app. */
function isAdminState(value: unknown): value is AdminState {
  if (typeof value !== "object" || value === null) return false;
  const state = value as Record<string, unknown>;
  return (
    Array.isArray(state.products) &&
    Array.isArray(state.categories) &&
    Array.isArray(state.brands) &&
    Array.isArray(state.users) &&
    Array.isArray(state.orders) &&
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
