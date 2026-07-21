import type { LucideIcon } from "lucide-react";

export interface NavLink {
  label: string;
  href: string;
}

export interface Category {
  name: string;
  href: string;
  icon: LucideIcon;
  /**
   * Optional thumbnail served from `public/categories/`. Falls back to `icon`
   * when absent (e.g. the "More Categories" entry, which has no single image).
   */
  image?: string;
}
