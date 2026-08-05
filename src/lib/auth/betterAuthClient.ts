import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { AuthClient } from "./authClient";
import type { AuthResult, LoginCredentials, RegisterInput } from "./types";
import type { SessionStorage } from "./storage";
import {
  createPhoneEmail,
  isPhoneEmail,
  normalizePhone,
} from "./validation";
import { completeResellerRegistrationAction } from "@/lib/actions/sessionActions";

// When NEXT_PUBLIC_APP_URL is set, use it; otherwise let Better Auth resolve
// the origin from `window.location` in the browser. This avoids baking
// "http://localhost:3000" into the client bundle when the env var is absent
// at build time (which caused "Failed to fetch" in production).
//
// `inferAdditionalFields` mirrors the server's `user.additionalFields.phone` so
// the client is allowed to send `phone` on sign-up (otherwise it is rejected as
// an unknown field). We pass an explicit schema rather than importing the server
// options (which pull in the Prisma adapter / server-only code).
export const betterAuthReactClient = createAuthClient({
  ...(process.env.NEXT_PUBLIC_APP_URL
    ? { baseURL: process.env.NEXT_PUBLIC_APP_URL }
    : {}),
  plugins: [
    inferAdditionalFields({
      user: {
        phone: { type: "string" },
      },
    }),
  ],
});

/**
 * Convert a stored `email` into the logical value exposed to the UI. Internal
 * phone-derived sentinels (`{phone}@phone.bitoron.bd`) are mapped back to `null`
 * so consumers see "no email" rather than a fake address.
 */
function logicalEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  return isPhoneEmail(email) ? null : email;
}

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
          email: logicalEmail(res.data.user.email),
          emailVerified: res.data.user.emailVerified,
          role: ((res.data.user as { role?: string }).role ?? "CUSTOMER") as import("./types").UserRole,
          phone: (res.data.user as { phone?: string }).phone,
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
        // Bitoron is phone-first. `phone` is the real identifier and is required by
        // the schema (NOT NULL, @unique). `email` is optional for customers: when
        // blank we derive a unique, internal sentinel id so Better Auth's
        // email/password flow has an identifier. The sentinel is never shown to the
        // user (see `logicalEmail` / `isPhoneEmail`).
        const normalizedPhone = normalizePhone(input.phone);
        const trimmedEmail = input.email.trim();
        const identifier = trimmedEmail
          ? trimmedEmail
          : createPhoneEmail(normalizedPhone);

        const res = await betterAuthReactClient.signUp.email({
          email: identifier,
          password: input.password,
          name: input.name,
          phone: normalizedPhone,
        });

        if (res.error) {
          return { ok: false, error: res.error.message || "Registration failed." };
        }

        if (input.role === "reseller") {
          // Best-effort: the Better Auth account already exists at this point.
          // A failure here shouldn't strand the user with no account at all —
          // it's logged so it can be retried/fixed rather than silently lost.
          const result = await completeResellerRegistrationAction();
          if (!result.success) {
            console.error("[register] Failed to complete reseller registration:", result.error);
          }
        }

        const user = {
          id: res.data.user.id,
          name: res.data.user.name,
          email: logicalEmail(res.data.user.email),
          emailVerified: res.data.user.emailVerified,
          role: (input.role === "reseller" ? "RESELLER" : "CUSTOMER") as import("./types").UserRole,
          phone: normalizedPhone,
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
