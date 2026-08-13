"use client";

import Link from "next/link";
import { Bell, ExternalLink, LogOut, Menu, Shield, User } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAdminRole } from "@/components/admin/useAdminRole";
import { ROLE_LABELS } from "@/lib/admin";

interface AdminTopbarProps {
  onMenuClick: () => void;
  unreadCount?: number;
}

export default function AdminTopbar({ onMenuClick, unreadCount = 0 }: AdminTopbarProps) {
  const { user, logout } = useAuth();
  const role = useAdminRole();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-gray-100 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open menu"
          className="flex size-9 items-center justify-center rounded-lg text-ink-600 hover:bg-gray-50 lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <span className="text-sm font-semibold text-ink-900">Admin Dashboard</span>
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <Link
          href="/"
          className="hidden items-center gap-1.5 text-sm font-medium text-ink-500 transition-colors hover:text-primary-600 sm:flex"
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          View store
        </Link>

        <Link
          href="/admin/notifications"
          aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
          className="relative flex size-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-gray-50 hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Bell className="size-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-accent-500 text-[10px] font-bold text-white">
              {unreadCount}
            </span>
          )}
        </Link>

        <Link
          href="/admin/settings/profile"
          className="flex items-center gap-2 rounded-full px-1 py-1 transition-colors hover:bg-gray-50"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-primary-50 text-primary-600">
            <User className="size-4" aria-hidden="true" />
          </span>
          <span className="hidden flex-col leading-tight sm:flex">
            <span className="text-sm font-semibold text-ink-800">{user?.name ?? "Admin"}</span>
            {role && <span className="text-[11px] text-ink-400">{ROLE_LABELS[role]}</span>}
          </span>
        </Link>

        <Link
          href="/admin/settings/profile"
          aria-label="Account security"
          className="flex size-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-gray-50 hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <Shield className="size-4" aria-hidden="true" />
        </Link>

        <button
          type="button"
          onClick={() => logout()}
          aria-label="Log out"
          className="flex size-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-gray-50 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
