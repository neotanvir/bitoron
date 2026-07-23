/**
 * Client-side persistence for the user's recent search terms. Mirrors the
 * SSR-safe localStorage pattern used by the cart/auth stores: every method
 * no-ops off the browser and swallows quota/parse errors.
 */

const STORAGE_KEY = "bitoron.search.recent.v1";
const MAX_RECENT = 6;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function read(): string[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === "string");
  } catch {
    return [];
  }
}

function write(terms: string[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(terms));
  } catch {
    // Best-effort persistence — ignore quota/serialization failures.
  }
}

export function getRecentSearches(): string[] {
  return read();
}

/** Adds a term to the front (most recent first), de-duplicated and capped. */
export function addRecentSearch(term: string): string[] {
  const trimmed = term.trim();
  if (!trimmed) return read();
  const existing = read().filter(
    (value) => value.toLowerCase() !== trimmed.toLowerCase(),
  );
  const next = [trimmed, ...existing].slice(0, MAX_RECENT);
  write(next);
  return next;
}

export function removeRecentSearch(term: string): string[] {
  const next = read().filter(
    (value) => value.toLowerCase() !== term.trim().toLowerCase(),
  );
  write(next);
  return next;
}

export function clearRecentSearches(): void {
  write([]);
}
