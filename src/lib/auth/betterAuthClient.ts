import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { AuthClient } from "./authClient";
import type { AuthResult, ChangeEmailInput, ChangePasswordInput, LoginCredentials, RegisterInput } from "./types";
import type { SessionStorage } from "./storage";
import {
  createPhoneEmail,
  isPhoneEmail,
  normalizePhone,
} from "./validation";
import {
  checkRegistrationConflictsAction,
  completeResellerRegistrationAction,
  resolveLoginIdentifierAction,
} from "@/lib/actions/sessionActions";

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
        const resolution = await resolveLoginIdentifierAction(credentials.email);
        if (resolution.throttled) {
          return { ok: false, error: "Too many attempts. Please wait a minute and try again." };
        }
        const resolvedEmail = resolution.email || credentials.email;

        const res = await betterAuthReactClient.signIn.email({
          email: resolvedEmail,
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
      const trimmedEmail = input.email ? input.email.trim() : "";
      const normalizedPhone = normalizePhone(input.phone);

      try {
        // Bitoron is phone-first. `phone` is the real identifier and is required by
        // the schema (NOT NULL, @unique). `email` is optional for customers: when
        // blank we derive a unique, internal sentinel id so Better Auth's
        // email/password flow has an identifier. The sentinel is never shown to the
        // user (see `logicalEmail` / `isPhoneEmail`).
        const identifier = trimmedEmail
          ? trimmedEmail
          : createPhoneEmail(normalizedPhone);

        // Pre-check duplicates: Better Auth collapses Prisma unique-constraint
        // errors into a generic "Failed to create user", so check the unique
        // columns ourselves for an actionable message. Fails open if the
        // check itself cannot run.
        let conflicts: { phoneExists: boolean; emailExists: boolean; throttled?: boolean } = {
          phoneExists: false,
          emailExists: false,
        };
        try {
          conflicts = await checkRegistrationConflictsAction(
            normalizedPhone,
            trimmedEmail || null,
          );
        } catch {
          // Network hiccup — proceed; signUp below surfaces its own error.
        }
        if (conflicts.throttled) {
          return {
            ok: false,
            error: "Too many attempts. Please wait a minute and try again.",
          };
        }
        if (conflicts.phoneExists) {
          return {
            ok: false,
            error: "This phone number is already registered. Please login or use another number.",
          };
        }
        if (conflicts.emailExists) {
          return {
            ok: false,
            error: "This email is already registered. Please login or use another email.",
          };
        }

        const res = await betterAuthReactClient.signUp.email({
          email: identifier,
          password: input.password,
          name: input.name,
          phone: normalizedPhone,
        });

        if (res.error) {
          const rawMsg = (res.error.message || "").toLowerCase();
          let userMessage = "Failed to create account. Please try again.";

          if (rawMsg.includes("phone") || rawMsg.includes("user_phone_key")) {
            userMessage = "This phone number is already registered. Please login or use another number.";
          } else if (rawMsg.includes("email") || rawMsg.includes("user_email_key")) {
            userMessage = "This email is already registered. Please login or use another email.";
          } else if (rawMsg.includes("user already exists") || rawMsg.includes("already registered")) {
            userMessage = trimmedEmail
              ? "This email is already registered. Please login or use another email."
              : "This phone number is already registered. Please login or use another number.";
          } else if (res.error.message) {
            userMessage = res.error.message;
          }

          return { ok: false, error: userMessage };
        }

        if (input.role === "reseller") {
          const result = await completeResellerRegistrationAction();
          if (!result.success) {
            console.error("[register] Failed to complete reseller registration:", result.error);
            return {
              ok: false,
              error: result.error || "Account created, but reseller profile activation failed. Please try again or contact support.",
            };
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
        const rawMsg = err instanceof Error ? err.message.toLowerCase() : "";
        let userMessage = "Failed to create account. Please try again.";

        if (rawMsg.includes("phone") || rawMsg.includes("user_phone_key")) {
          userMessage = "This phone number is already registered. Please login or use another number.";
        } else if (rawMsg.includes("email") || rawMsg.includes("user_email_key")) {
          userMessage = "This email is already registered. Please login or use another email.";
        } else if (rawMsg.includes("user already exists") || rawMsg.includes("already registered")) {
          userMessage = trimmedEmail
            ? "This email is already registered. Please login or use another email."
            : "This phone number is already registered. Please login or use another number.";
        }

        return { ok: false, error: userMessage };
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

    async requestPasswordReset(input): Promise<AuthResult> {
      try {
        // `redirectTo` points Better Auth's own reset-link redirect at our
        // real /reset-password page (which reads ?token= from searchParams)
        // instead of its default "/".
        await betterAuthReactClient.requestPasswordReset({
          email: input.email,
          redirectTo: "/reset-password",
        });
      } catch {
        // Swallowed intentionally — see the unconditional `ok: true` below.
      }

      // Always report success regardless of outcome: Better Auth's own
      // endpoint already responds the same way whether or not the email
      // exists, specifically to prevent account enumeration. Mirroring that
      // here (rather than branching on the result) keeps that guarantee
      // even if the underlying call throws.
      return { ok: true };
    },

    async resetPassword(input): Promise<AuthResult> {
      try {
        const res = await betterAuthReactClient.resetPassword({
          newPassword: input.password,
          token: input.token,
        });

        if (res.error) {
          return {
            ok: false,
            error: res.error.message || "Failed to reset password. The link may have expired.",
          };
        }

        return { ok: true };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to reset password.";
        return { ok: false, error: message };
      }
    },

    async changePassword(input: ChangePasswordInput): Promise<AuthResult> {
      try {
        if (input.newPassword !== input.confirmNewPassword) {
          return { ok: false, error: "New password and confirmation do not match." };
        }

        // `revokeOtherSessions: true` — session invalidation on password change:
        // every other device's session is revoked server-side; the session
        // making this request is deliberately left alone so the user isn't
        // logged out of the device they're using.
        const res = await betterAuthReactClient.changePassword({
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
          revokeOtherSessions: true,
        });

        if (res.error) {
          return { ok: false, error: res.error.message || "Failed to change password." };
        }

        return { ok: true };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to change password.";
        return { ok: false, error: message };
      }
    },

    async changeEmail(input: ChangeEmailInput): Promise<AuthResult> {
      try {
        // `callbackURL` only affects where the browser lands after the
        // final confirmation link is clicked (see /verify-email, which
        // already handles both signup verification and change-email tokens
        // via the token's own embedded requestType) — it never bypasses
        // verification itself.
        const res = await betterAuthReactClient.changeEmail({
          newEmail: input.newEmail,
          callbackURL: "/profile",
        });

        if (res.error) {
          return { ok: false, error: res.error.message || "Failed to request email change." };
        }

        return { ok: true };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to request email change.";
        return { ok: false, error: message };
      }
    },

    async verifyEmail(token: string): Promise<AuthResult> {
      try {
        const res = await betterAuthReactClient.verifyEmail({ query: { token } });

        if (res.error) {
          return {
            ok: false,
            error: res.error.message || "Failed to verify email. The link may have expired.",
          };
        }

        const session = storage.load();
        return { ok: true, session: session ?? undefined };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to verify email.";
        return { ok: false, error: message };
      }
    },
  };
}
