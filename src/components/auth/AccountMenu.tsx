"use client";

import Link from "next/link";
import { LayoutDashboard, LogOut, Settings, User } from "lucide-react";
import { useAuth, type AuthContextUser } from "@/components/auth/AuthProvider";

function rolesOf(user: AuthContextUser): string[] {
  return "roles" in user && Array.isArray(user.roles)
    ? user.roles
    : "role" in user && user.role
      ? [user.role]
      : [];
}

/**
 * Resolves the appropriate dashboard URL based on server-verified roles.
 * Never parses email strings.
 */
function getDashboardHref(user: AuthContextUser): string {
  const roles = rolesOf(user);

  if (roles.includes("ADMIN") || roles.includes("SUPER_ADMIN") || roles.includes("STAFF")) {
    return "/admin";
  }
  if (roles.includes("RESELLER")) {
    return "/reseller";
  }
  return "/profile";
}

/**
 * Routes each role to its own integrated Settings surface — admin-tier and
 * reseller accounts now have Settings pages nested in their dashboards
 * (`/admin/settings/profile`, `/reseller/settings`) rather than the bare
 * `/profile` route, which remains the customer's canonical account page.
 */
function getAccountHref(user: AuthContextUser): string {
  const roles = rolesOf(user);

  if (roles.includes("ADMIN") || roles.includes("SUPER_ADMIN") || roles.includes("MANAGER") || roles.includes("STAFF")) {
    return "/admin/settings/profile";
  }
  if (roles.includes("RESELLER")) {
    return "/reseller/settings";
  }
  return "/profile";
}

export default function AccountMenu() {
  const { user, status, logout } = useAuth();

  if (status === "loading") {
    return (
      <div className="flex items-center justify-end gap-2" aria-hidden="true">
        <div className="h-7 w-20 animate-pulse rounded-full bg-gray-100" />
        <div className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2">
          <div className="size-8 animate-pulse rounded-full bg-gray-100" />
          <div className="hidden h-6 w-16 animate-pulse rounded bg-gray-100 lg:block" />
        </div>
      </div>
    );
  }

  if (status === "authenticated" && user) {
    const firstName = user.name.split(" ")[0] || user.name;
    const dashboardHref = getDashboardHref(user);
    const accountHref = getAccountHref(user);
    // Admin-tier and reseller accounts have their own dashboard, which
    // already carries a Settings entry point (`/admin/settings/profile`,
    // `/reseller/settings`) — showing this shortcut too is redundant for
    // them. Customers have no dashboard, so it's their only account entry
    // point and stays visible.
    const hasOwnDashboard = dashboardHref !== "/";

    return (
      <div className="flex items-center justify-end gap-2">
        <Link
          href={dashboardHref}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-700 transition-colors hover:bg-primary-100"
        >
          <LayoutDashboard className="size-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Dashboard</span>
        </Link>
        {!hasOwnDashboard && (
          <Link
            href={accountHref}
            aria-label="Account settings"
            className="hidden items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-ink-600 transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700 sm:inline-flex"
          >
            <Settings className="size-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Account</span>
          </Link>
        )}
        <span className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-left">
          <span className="flex size-8 items-center justify-center rounded-full bg-gray-100 text-ink-600">
            <User className="size-4" aria-hidden="true" />
          </span>
          <span className="hidden leading-tight lg:block">
            <span className="block text-[11px] text-ink-400">Signed in</span>
            <span className="block text-xs font-semibold text-ink-800">Hi, {firstName}</span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => logout()}
          aria-label="Log out"
          className="flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-semibold text-ink-600 transition-colors hover:border-accent-300 hover:bg-accent-50 hover:text-accent-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <LogOut className="size-3.5" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end">
      <Link
        href="/login"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-left transition-colors hover:bg-gray-50"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-ink-600">
          <User className="size-4" aria-hidden="true" />
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-[11px] text-ink-400">Login / Register</span>
          <span className="block text-xs font-semibold text-ink-800">My Account</span>
        </span>
      </Link>
    </div>
  );
}
