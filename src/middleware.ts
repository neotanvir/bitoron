import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // Read session cookie issued by Better Auth or session storage
  const sessionToken =
    request.cookies.get("better-auth.session_token")?.value ||
    request.cookies.get("bitoron_session_id")?.value;

  const isGuest = !sessionToken;

  // 1. Admin Routes Protection (/admin/*)
  if (pathname.startsWith("/admin")) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 2. Reseller Dashboard Protection (/reseller/dashboard)
  if (pathname.startsWith("/reseller/dashboard")) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 3. Customer Profile Protection (/profile/*)
  if (pathname.startsWith("/profile")) {
    if (isGuest) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // 4. Redirect authenticated users away from /login or /register if already logged in
  if ((pathname === "/login" || pathname === "/register") && !isGuest) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/reseller/dashboard/:path*",
    "/profile/:path*",
    "/login",
    "/register",
  ],
};
