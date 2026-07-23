"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { Loader2, LogOut } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { isAdminUser } from "@/lib/admin";
import AdminLogin from "@/components/admin/AdminLogin";

/**
 * Gates the `/admin` area. There is no separate admin login URL: when there's
 * no session, the login screen renders inline at the current URL; on success
 * the dashboard replaces it. Signed-in non-admins get an access-denied screen.
 * (A real deployment would also enforce this server-side via middleware.)
 */
export default function AdminGuard({ children }: { children: ReactNode }) {
  const { status, user, logout } = useAuth();

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-ink-400">
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
        <span className="sr-only">Checking access…</span>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return <AdminLogin />;
  }

  if (!isAdminUser(user)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 px-4 text-center">
        <div>
          <h1 className="text-lg font-bold text-ink-900">Access denied</h1>
          <p className="mt-1 max-w-sm text-sm text-ink-500">
            The account <span className="font-medium text-ink-700">{user?.email}</span> doesn&rsquo;t
            have admin access. Sign in with an admin account to continue.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Switch account
          </button>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-full border border-gray-200 px-4 text-sm font-semibold text-ink-800 transition-colors hover:bg-gray-50"
          >
            Go to store
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
