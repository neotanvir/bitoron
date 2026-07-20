import type { LucideIcon } from "lucide-react";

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
