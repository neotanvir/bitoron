import {
  Banknote,
  FolderTree,
  LayoutDashboard,
  MonitorPlay,
  Package,
  Settings,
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
  { label: "Homepage", href: "/admin/homepage", icon: MonitorPlay },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag },
  { label: "Courier", href: "/admin/courier", icon: Truck },
  { label: "Users", href: "/admin/customers", icon: Users },
  { label: "Resellers", href: "/admin/resellers", icon: Store },
  { label: "Wallets", href: "/admin/wallets", icon: Wallet },
  { label: "Withdrawals", href: "/admin/withdrawals", icon: Banknote },
  { label: "Coupons", href: "/admin/coupons", icon: Ticket },
  { label: "Reviews", href: "/admin/reviews", icon: Star },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];
