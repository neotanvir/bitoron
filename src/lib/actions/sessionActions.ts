"use server";

import { cookies } from "next/headers";
import { requireAuth, tryGetAuthenticatedUser, type AuthenticatedUser } from "@/lib/auth/serverAuth";
import { prisma } from "@/lib/prisma";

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
