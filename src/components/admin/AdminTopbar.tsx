"use client";

import Link from "next/link";
import { Bell, ExternalLink, Menu, Settings, User } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AccountMenuDropdown, type AccountMenuLink } from "@/components/auth/AccountMenu";
import { useAdminRole } from "@/components/admin/useAdminRole";
import { ROLE_LABELS } from "@/lib/admin";

interface AdminTopbarProps {
  onMenuClick: () => void;
  unreadCount?: number;
}

const ADMIN_ACCOUNT_LINKS: AccountMenuLink[] = [
  { label: "Profile", href: "/admin/settings/profile", icon: User },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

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

        {/* Consolidated account dropdown — replaces the former separate
            avatar link, "Account security" link (same href), and logout
            icon button. Profile / Settings / Logout in one menu. */}
        <AccountMenuDropdown
          nameLine={user?.name ?? "Admin"}
          bottomText={role ? ROLE_LABELS[role] : undefined}
          avatarClassName="bg-primary-50 text-primary-600"
          links={ADMIN_ACCOUNT_LINKS}
          logout={logout}
          menuAriaLabel="Admin account menu"
        />
      </div>
    </header>
  );
}
