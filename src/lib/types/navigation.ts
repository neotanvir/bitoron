import type { LucideIcon } from "lucide-react";

export interface NavLink {
  label: string;
  href: string;
}

export interface Category {
  name: string;
  href: string;
  icon: LucideIcon;
}
