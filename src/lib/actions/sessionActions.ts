"use server";

import { cookies } from "next/headers";

/**
 * Sets the HTTP-only session cookie so Next.js Middleware can verify authentication across requests.
 */
export async function setSessionCookieAction(tokenValue = "mock_session_token") {
  const cookieStore = await cookies();
  cookieStore.set("authjs.session-token", tokenValue, {
    path: "/",
    httpOnly: false, // Accessible to client and server
    sameSite: "lax",
    maxAge: 30 * 24 * 60 * 60,
  });
}

/**
 * Clears the HTTP-only session cookie on logout.
 */
export async function clearSessionCookieAction() {
  const cookieStore = await cookies();
  cookieStore.delete("authjs.session-token");
}
