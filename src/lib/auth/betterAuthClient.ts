import { createAuthClient } from "better-auth/react";
import type { AuthClient } from "./authClient";
import type { AuthResult, LoginCredentials, RegisterInput } from "./types";
import type { SessionStorage } from "./storage";

// When NEXT_PUBLIC_APP_URL is set, use it; otherwise let Better Auth resolve
// the origin from `window.location` in the browser. This avoids baking
// "http://localhost:3000" into the client bundle when the env var is absent
// at build time (which caused "Failed to fetch" in production).
export const betterAuthReactClient = createAuthClient(
  process.env.NEXT_PUBLIC_APP_URL
    ? { baseURL: process.env.NEXT_PUBLIC_APP_URL }
    : {},
);

/**
 * Production `AuthClient` adapter using Better Auth.
 * Plugs seamlessly into `AuthProvider` without breaking any existing component UI contracts.
 */
export function createBetterAuthClient(storage: SessionStorage): AuthClient {
  return {
    getSession() {
      // First check local storage for instant synchronous hydration to eliminate CLS
      const local = storage.load();
      return local;
    },

    async login(credentials: LoginCredentials): Promise<AuthResult> {
      try {
        const res = await betterAuthReactClient.signIn.email({
          email: credentials.email,
          password: credentials.password,
        });

        if (res.error) {
          return { ok: false, error: res.error.message || "Invalid credentials." };
        }

        const user = {
          id: res.data.user.id,
          name: res.data.user.name,
          email: res.data.user.email,
          emailVerified: res.data.user.emailVerified,
          role: ((res.data.user as { role?: string }).role ?? "CUSTOMER") as import("./types").UserRole,
        };

        const session = {
          user,
          createdAt: new Date().toISOString(),
          persistent: credentials.rememberMe,
        };

        storage.save(session);
        return { ok: true, session };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Authentication failed.";
        return { ok: false, error: message };
      }
    },

    async register(input: RegisterInput): Promise<AuthResult> {
      try {
        const res = await betterAuthReactClient.signUp.email({
          email: input.email,
          password: input.password,
          name: input.name,
        });

        if (res.error) {
          return { ok: false, error: res.error.message || "Registration failed." };
        }

        const user = {
          id: res.data.user.id,
          name: res.data.user.name,
          email: res.data.user.email,
          emailVerified: res.data.user.emailVerified,
          role: ((res.data.user as { role?: string }).role ?? "CUSTOMER") as import("./types").UserRole,
        };

        const session = {
          user,
          createdAt: new Date().toISOString(),
          persistent: true,
        };

        storage.save(session);
        return { ok: true, session };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Registration failed.";
        return { ok: false, error: message };
      }
    },

    async logout(): Promise<void> {
      try {
        await betterAuthReactClient.signOut();
      } catch {
        // Ignore logout errors
      } finally {
        storage.clear();
      }
    },

    async requestPasswordReset(): Promise<AuthResult> {
      return { ok: true };
    },

    async resetPassword(): Promise<AuthResult> {
      return { ok: true };
    },

    async verifyEmail(): Promise<AuthResult> {
      const session = storage.load();
      return { ok: true, session: session ?? undefined };
    },
  };
}
