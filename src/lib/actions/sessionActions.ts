"use server";

import { cookies } from "next/headers";

/**
 * Better Auth session cookie name (matches the middleware + betterAuth config).
 * Falls back to the legacy mock cookie for the migration window.
 */
const SESSION_COOKIE = "better-auth.session_token";

/**
 * Sets the session cookie so Next.js Middleware can verify authentication
 * across requests. (Better Auth sets this itself in production; this action
 * exists for the mock/legacy login path.)
 */
export async function setSessionCookieAction(tokenValue = "mock_session_token") {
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
 * Server Action for validating credentials server-side without bundling
 * server-only packages (argon2, fs) into Client Components.
 */
export async function validateCredentialsAction(email: string, password: string) {
  const { AuthService } = await import("@/lib/auth/AuthService");
  const authUser = await AuthService.validateCredentials(email, password);
  if (!authUser) return null;
  return {
    id: authUser.id,
    name: authUser.name,
    email: authUser.email || email,
    role: authUser.role,
  };
}
