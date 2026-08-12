"use server";

import { cookies } from "next/headers";
import { requireAuth, tryGetAuthenticatedUser, type AuthenticatedUser } from "@/lib/auth/serverAuth";
import { prisma } from "@/lib/prisma";

import { createPhoneEmail, normalizePhone } from "@/lib/auth/validation";

/**
 * Better Auth session cookie name (matches the middleware + betterAuth config).
 */
const SESSION_COOKIE = "better-auth.session_token";

/**
 * Server Action for client components (AuthProvider) to fetch the server-verified
 * AuthenticatedUser DTO ({ id, email, name, roles, permissions }) upon session load or login.
 */
export async function getSessionUserAction(): Promise<AuthenticatedUser | null> {
  return tryGetAuthenticatedUser();
}

/**
 * Resolves a user-supplied login identifier (email address or phone number)
 * to the stored `User.email` value in the database.
 *
 * If the input contains `@`, it is returned as an email address (lowercased).
 * If the input is a phone number, it is normalized and looked up in the DB.
 * If found, its `User.email` (which may be a real email or a phone sentinel) is returned.
 * If not found, a synthetic sentinel email is returned so Better Auth's sign-in flow
 * proceeds to verify credentials and returns standard "Invalid credentials" error,
 * preventing account enumeration.
 */
export async function resolveLoginIdentifierAction(
  identifier: string,
): Promise<{ success: boolean; email: string }> {
  const trimmed = identifier.trim();
  if (!trimmed) return { success: false, email: "" };

  if (trimmed.includes("@")) {
    return { success: true, email: trimmed.toLowerCase() };
  }

  const normalizedPhone = normalizePhone(trimmed);
  if (!normalizedPhone) {
    return { success: true, email: trimmed };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { phone: normalizedPhone },
      select: { email: true },
    });

    if (user?.email) {
      return { success: true, email: user.email };
    }

    // Fallback if phone is not registered: return synthetic sentinel address
    return { success: true, email: createPhoneEmail(normalizedPhone) };
  } catch (error) {
    console.error("[resolveLoginIdentifierAction] Identifier resolution error:", error);
    return { success: true, email: createPhoneEmail(normalizedPhone) };
  }
}

/**
 * Sets the session cookie so Next.js Middleware can verify authentication
 * across requests.
 */
export async function setSessionCookieAction(tokenValue?: string) {
  if (!tokenValue) return;
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, tokenValue, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60,
  });
}

/**
 * Clears the session cookie on logout.
 */
export async function clearSessionCookieAction() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

/**
 * Completes reseller registration for the just-signed-up, now-authenticated
 * user: creates their Reseller profile and assigns the RESELLER role. Store
 * details (name, slug, etc.) are intentionally left blank — collected later,
 * not at signup. Called once, immediately after a successful "Become a
 * Reseller" signup (see betterAuthClient.ts's `register`).
 */
export async function completeResellerRegistrationAction(): Promise<{ success: boolean; error?: string }> {
  try {
    const identity = await requireAuth();

    const resellerRole = await prisma.role.findUnique({ where: { name: "RESELLER" } });
    if (!resellerRole) {
      return { success: false, error: "RESELLER role is not configured in the system." };
    }

    await prisma.$transaction([
      prisma.userRole.upsert({
        where: { userId_roleId: { userId: identity.id, roleId: resellerRole.id } },
        create: { userId: identity.id, roleId: resellerRole.id },
        update: {},
      }),
      prisma.reseller.upsert({
        where: { userId: identity.id },
        create: { userId: identity.id, status: "PENDING", verificationStatus: "PENDING" },
        update: {},
      }),
    ]);

    return { success: true };
  } catch (error) {
    console.error("[completeResellerRegistrationAction] Failed to complete reseller registration:", error);
    return { success: false, error: "Failed to complete reseller profile activation. Please try again or contact support." };
  }
}
