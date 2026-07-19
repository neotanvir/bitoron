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
  price: number;
  originalPrice: number;
  discountPercent: number;
  profit: number;
  rating: number;
  reviewCount: number;
  soldCount: number;
  tone: "amber" | "rose" | "sky" | "emerald" | "violet" | "orange";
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
