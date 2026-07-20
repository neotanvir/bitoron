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

export interface Product {
  id: string;
  name: string;
  brand: string;
  categorySlug: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  profit: number;
  rating: number;
  reviewCount: number;
  soldCount: number;
  inStock: boolean;
  tone: "amber" | "rose" | "sky" | "emerald" | "violet" | "orange";
}

export interface FilterOption {
  id: string;
  label: string;
  count: number;
}

export interface PriceRangeOption {
  id: string;
  label: string;
  min: number;
  max: number | null;
}

export interface SortOption {
  id: string;
  label: string;
}

export type ProductFilter = "popular" | "best-profit" | "new-arrival";

export interface FeatureHighlight {
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface Step {
  number: string;
  title: string;
  description: string;
  icon: LucideIcon;
}

export interface Stat {
  label: string;
  value: string;
  icon: LucideIcon;
}

export interface Testimonial {
  name: string;
  role: string;
  quote: string;
  rating: number;
  initials: string;
}

export interface TrustBadge {
  title: string;
  description: string;
  icon: LucideIcon;
}
