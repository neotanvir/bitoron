import type { Session } from "./types";

/**
 * Persistence boundary for the auth session. The mock client saves/restores
 * the session through this interface, so a real implementation (secure cookie,
 * Better Auth, NextAuth) can replace it without touching the provider or UI.
 */
export interface SessionStorage {
  load(): Session | null;
  save(session: Session): void;
  clear(): void;
}

const DEFAULT_STORAGE_KEY = "bitoron.session.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  const session = value as Record<string, unknown>;
  const user = session.user as Record<string, unknown> | undefined;
  if (typeof user !== "object" || user === null) return false;
  return typeof user.id === "string" && typeof user.email === "string";
}

/**
 * localStorage-backed session storage. Safe during SSR (methods no-op without
 * `window`) and resilient to corrupt data.
 */
export function createLocalSessionStorage(
  key: string = DEFAULT_STORAGE_KEY,
): SessionStorage {
  return {
    load() {
      if (!isBrowser()) return null;
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (isSession(parsed)) {
          if (!document.cookie.includes("authjs.session-token")) {
            document.cookie = "authjs.session-token=mock_session_token; path=/; max-age=2592000; SameSite=Lax";
          }
          return parsed;
        }
        return null;
      } catch {
        return null;
      }
    },
    save(session) {
      if (!isBrowser()) return;
      try {
        window.localStorage.setItem(key, JSON.stringify(session));
        document.cookie = "authjs.session-token=mock_session_token; path=/; max-age=2592000; SameSite=Lax";
      } catch {
        // Best-effort persistence.
      }
    },
    clear() {
      if (!isBrowser()) return;
      try {
        window.localStorage.removeItem(key);
        document.cookie = "authjs.session-token=; path=/; max-age=0; SameSite=Lax";
      } catch {
        // Nothing actionable if removal fails.
      }
    },
  };
}
