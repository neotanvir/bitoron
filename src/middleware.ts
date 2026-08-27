import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Better Auth session cookie names (standard HTTP & HTTPS Secure versions).
 */
const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
];

/**
 * Edge middleware — route protection.
 * Performs fast session token presence check before requests reach server page components.
 * Protects /admin, /reseller, /profile, and /api/admin; redirects guests to /login.
 * Authenticated users visiting /login or /register are redirected home.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const sessionToken = SESSION_COOKIE_NAMES.reduce<string | undefined>(
    (found, name) => found || request.cookies.get(name)?.value,
    undefined,
  );

  const isGuest = !sessionToken;

  // Public routes — never require a session.
  const isPublicRoute =
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/products") ||
    pathname.startsWith("/categories") ||
    pathname.startsWith("/about") ||
    pathname.startsWith("/contact") ||
    pathname.startsWith("/blog");

  if (isPublicRoute) {
    // QF1: removed the cookie-presence redirect to "/" for /login|/register —
    // it locked out users with expired session cookies (middleware can't
    // validate signatures at the edge). Authenticated users are still routed
    // away from these pages by GuestOnly, using the server-verified session.
    return NextResponse.next();
  }

  // Protected Route Guards
  if (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/reseller") ||
    pathname.startsWith("/profile")
  ) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      const target = request.nextUrl.pathname + request.nextUrl.search;
      loginUrl.searchParams.set("redirect", target);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/api/admin/:path*",
    "/reseller",
    "/reseller/:path*",
    "/profile/:path*",
    "/login",
    "/register",
  ],
};
