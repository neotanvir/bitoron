"use server";

import { cookies } from "next/headers";
import { tryGetAuthenticatedUser, type AuthenticatedUser } from "@/lib/auth/serverAuth";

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
