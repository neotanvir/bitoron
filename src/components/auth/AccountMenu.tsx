"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  User,
} from "lucide-react";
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

const CUSTOMER_MENU_WIDTH = 224;
const CUSTOMER_MENU_MARGIN = 4;

const CUSTOMER_LINKS = [
  { label: "My Dashboard", href: "/profile", icon: LayoutDashboard },
  { label: "My Orders", href: "/profile?tab=orders", icon: Package },
  { label: "My Profile", href: "/profile?tab=profile", icon: User },
  { label: "Security", href: "/profile?tab=security", icon: ShieldCheck },
] as const;

/**
 * Customer header account control — a single "Account / Hi, Name" trigger
 * that opens a dropdown consolidating the former Dashboard/Account/Logout
 * button row. The panel is portaled to `document.body` with `fixed`
 * coordinates clamped to the viewport (same pattern as the admin
 * `ActionMenu`), so it never overflows or gets clipped on mobile.
 */
function CustomerAccountMenu({ firstName, logout }: { firstName: string; logout: () => void }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function toggleOpen() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setCoords({
        top: rect.bottom + CUSTOMER_MENU_MARGIN,
        left: Math.max(
          CUSTOMER_MENU_MARGIN,
          Math.min(rect.left, window.innerWidth - CUSTOMER_MENU_WIDTH - CUSTOMER_MENU_MARGIN),
        ),
      });
    }
    setOpen((value) => !value);
  }

  useEffect(() => {
    if (!open) return;
    function handlePointer(event: MouseEvent) {
      const target = event.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function handleReposition() {
      setOpen(false);
    }
    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);
    // Any scroll or resize invalidates the captured coordinates — closing is
    // simpler and safer than tracking every scrollable ancestor.
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("resize", handleReposition);
    };
  }, [open]);

  return (
    <div className="relative flex items-center justify-end">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-gray-200 py-1 pl-1 pr-2 text-left transition-colors hover:border-primary-300 hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-ink-600">
          <User className="size-4" aria-hidden="true" />
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-[11px] text-ink-400">Account</span>
          <span className="block text-xs font-semibold text-ink-800">Hi, {firstName}</span>
        </span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Account menu"
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: CUSTOMER_MENU_WIDTH,
            }}
            className="z-50 overflow-hidden rounded-2xl border border-gray-100 bg-white py-1.5 shadow-lg"
          >
            {CUSTOMER_LINKS.map(({ label, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink-700 transition-colors hover:bg-gray-50 hover:text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600"
              >
                <Icon className="size-4 shrink-0 text-ink-400" aria-hidden="true" />
                {label}
              </Link>
            ))}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2.5 border-t border-gray-100 px-4 py-2.5 text-left text-sm font-semibold text-accent-600 transition-colors hover:bg-accent-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-600"
            >
              <LogOut className="size-4 shrink-0" aria-hidden="true" />
              Logout
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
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

    // Customers get a single consolidated account dropdown instead of the
    // flat Dashboard/Logout button row shown to admin-tier and reseller
    // accounts — `/profile` is their combined dashboard and settings page.
    if (dashboardHref === "/profile") {
      return <CustomerAccountMenu firstName={firstName} logout={logout} />;
    }

    return (
      <div className="flex items-center justify-end gap-2">
        <Link
          href={dashboardHref}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary-700 transition-colors hover:bg-primary-100"
        >
          <LayoutDashboard className="size-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Dashboard</span>
        </Link>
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
