import {
  Banknote,
  BarChart3,
  DatabaseBackup,
  FolderTree,
  History,
  Image,
  LayoutDashboard,
  MonitorPlay,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Tag,
  Ticket,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import type { AdminNavItem } from "./types";

export const adminNavItems: AdminNavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Categories", href: "/admin/categories", icon: FolderTree },
  { label: "Brands", href: "/admin/brands", icon: Tag },
  { label: "Media", href: "/admin/media", icon: Image },
  { label: "Homepage", href: "/admin/homepage", icon: MonitorPlay },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag },
  { label: "Reports", href: "/admin/reports", icon: BarChart3 },
  { label: "Courier", href: "/admin/courier", icon: Truck },
  { label: "Users", href: "/admin/users", icon: Users },
  { label: "Resellers", href: "/admin/resellers", icon: Store },
  { label: "Wallets", href: "/admin/wallets", icon: Wallet },
  { label: "Withdrawals", href: "/admin/withdrawals", icon: Banknote },
  { label: "Coupons", href: "/admin/coupons", icon: Ticket },
  { label: "Reviews", href: "/admin/reviews", icon: Star },
  { label: "Settings", href: "/admin/settings", icon: Settings },
  // SUPER_ADMIN-only — filtered out for every other role in AdminSidebar.
  { label: "Roles", href: "/admin/settings/roles", icon: ShieldCheck },
  // ADMIN/SUPER_ADMIN only — MANAGER excluded (Phase 3A decision), filtered
  // out in AdminSidebar.
  { label: "Audit Log", href: "/admin/audit-log", icon: History },
  // SUPER_ADMIN-only — filtered out for every other role in AdminSidebar.
  // Server-side enforcement lives in the page itself (requireRole) and in
  // every backupActions.ts action, not here — this only hides the link.
  { label: "Backup & Recovery", href: "/admin/backup-recovery", icon: DatabaseBackup },
];
