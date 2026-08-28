"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { adminNavItems } from "@/lib/admin";
import { useAdminRole } from "@/components/admin/useAdminRole";

// Nav items restricted to a subset of admin-tier roles. Absent from this map
// = visible to every admin-tier role (ADMIN/SUPER_ADMIN/MANAGER), matching
// today's behavior. Keeps the one Phase 2C-A addition (Roles) from showing a
// link that would just 403/redirect for ADMIN and MANAGER.
const NAV_ITEM_ROLES: Record<string, readonly string[]> = {
  "/admin/settings/roles": ["SUPER_ADMIN"],
  "/admin/audit-log": ["ADMIN", "SUPER_ADMIN"],
  "/admin/backup-recovery": ["SUPER_ADMIN"],
};

interface AdminSidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function AdminSidebar({ open, onClose }: AdminSidebarProps) {
  const pathname = usePathname();
  const role = useAdminRole();

  function isActive(href: string): boolean {
    return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
  }

  const visibleNavItems = adminNavItems.filter((item) => {
    const allowed = NAV_ITEM_ROLES[item.href];
    return !allowed || (role !== null && (allowed as readonly string[]).includes(role));
  });

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-gray-100 bg-white ${
          open ? "flex" : "hidden lg:flex"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-gray-100 px-5">
          <Link href="/admin" className="text-lg font-extrabold tracking-tight text-primary-600">
            Bitoron<span className="text-ink-900">.bd</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex size-9 items-center justify-center rounded-full text-ink-500 hover:bg-gray-50 lg:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Admin" className="flex-1 overflow-y-auto p-3">
          <ul className="flex flex-col gap-1">
            {visibleNavItems.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary-50 text-primary-700"
                        : "text-ink-600 hover:bg-gray-50 hover:text-ink-900"
                    }`}
                  >
                    <item.icon className="size-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
    </>
  );
}
