import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Edge middleware — route protection.
 *
 * Reads session cookies issued by Better Auth (`better-auth.session_token`)
 * and Auth.js (`authjs.session-token` / `__Secure-authjs.session-token`), with
 * legacy mock fallback (`bitoron.session.v1` / `bitoron_session_id`).
 * Protects /admin, /reseller, /profile, and /api/admin; redirects guests to /login.
 * Authenticated users visiting /login or /register are redirected home.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const sessionToken =
    request.cookies.get("better-auth.session_token")?.value ||
    request.cookies.get("authjs.session-token")?.value ||
    request.cookies.get("__Secure-authjs.session-token")?.value ||
    request.cookies.get("bitoron.session.v1")?.value ||
    request.cookies.get("bitoron_session_id")?.value;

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
    // Authenticated users hitting login/register go home.
    if ((pathname === "/login" || pathname === "/register") && !isGuest) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  // 1. Admin Routes Protection (/admin/*, /api/admin/*)
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 2. Reseller Dashboard Protection (/reseller/*)
  if (pathname.startsWith("/reseller")) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 3. Customer Profile Protection (/profile/*)
  if (pathname.startsWith("/profile")) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      loginUrl.searchParams.set("redirectTo", pathname);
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
