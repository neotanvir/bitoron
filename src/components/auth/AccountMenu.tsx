"use client";

import Link from "next/link";
import { LogOut, User } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";

/**
 * Header account control. Shows a login link for guests (and while the session
 * loads) and the signed-in user's name with a logout button once authenticated.
 */
export default function AccountMenu() {
  const { user, status, logout } = useAuth();

  if (status === "authenticated" && user) {
    const firstName = user.name.split(" ")[0] || user.name;
    return (
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-left">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <User className="size-4" aria-hidden="true" />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-[11px] text-ink-400">Signed in</span>
            <span className="block text-xs font-semibold text-ink-800">Hi, {firstName}</span>
          </span>
        </span>
        <button
          type="button"
          onClick={() => logout()}
          aria-label="Log out"
          className="flex size-8 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-gray-50 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <Link
      href="/login"
      className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-left transition-colors hover:bg-gray-50"
    >
      <span className="flex size-8 items-center justify-center rounded-full bg-gray-100 text-ink-600">
        <User className="size-4" aria-hidden="true" />
      </span>
      <span className="hidden leading-tight sm:block">
        <span className="block text-[11px] text-ink-400">Login / Register</span>
        <span className="block text-xs font-semibold text-ink-800">My Account</span>
      </span>
    </Link>
  );
}
