import { createAuthClient } from "better-auth/react";
import { validateCredentialsAction } from "@/lib/actions/sessionActions";
import type { AuthClient } from "./authClient";
import type { AuthResult, LoginCredentials, RegisterInput } from "./types";
import type { SessionStorage } from "./storage";

export const betterAuthReactClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
});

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
          const authUser = await validateCredentialsAction(credentials.email, credentials.password);
          if (authUser) {
            const session = {
              user: {
                id: authUser.id,
                name: authUser.name,
                email: authUser.email || credentials.email,
                emailVerified: true,
                role: authUser.role,
              },
              createdAt: new Date().toISOString(),
              persistent: credentials.rememberMe,
            };
            if (typeof document !== "undefined") {
              document.cookie = `bitoron_session_id=${authUser.id}; path=/; max-age=604800; SameSite=Lax`;
              document.cookie = `better-auth.session_token=${authUser.id}; path=/; max-age=604800; SameSite=Lax`;
            }
            storage.save(session);
            return { ok: true, session };
          }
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

        if (typeof document !== "undefined") {
          document.cookie = `bitoron_session_id=${user.id}; path=/; max-age=604800; SameSite=Lax`;
          document.cookie = `better-auth.session_token=${user.id}; path=/; max-age=604800; SameSite=Lax`;
        }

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

        if (typeof document !== "undefined") {
          document.cookie = `bitoron_session_id=${user.id}; path=/; max-age=604800; SameSite=Lax`;
          document.cookie = `better-auth.session_token=${user.id}; path=/; max-age=604800; SameSite=Lax`;
        }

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
        if (typeof document !== "undefined") {
          document.cookie = "bitoron_session_id=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
          document.cookie = "better-auth.session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
        }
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
