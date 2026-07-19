import {
  Headphones,
  Sparkles,
  Shirt,
  UtensilsCrossed,
  HeartPulse,
  Baby,
  Dumbbell,
  BookOpen,
  Car,
  LayoutGrid,
} from "lucide-react";
import type { Category, NavLink } from "@/lib/types";

export const primaryNavLinks: NavLink[] = [
  { label: "Home", href: "/" },
  { label: "Products", href: "/products" },
  { label: "Become a Reseller", href: "/become-a-reseller" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Pricing", href: "/pricing" },
  { label: "Blog", href: "/blog" },
  { label: "Contact Us", href: "/contact" },
];

/** Full category names, as shown in the sidebar list. */
export const sidebarCategories: Category[] = [
  { name: "Electronics", href: "/categories/electronics", icon: Headphones },
  { name: "Beauty & Personal Care", href: "/categories/beauty-personal-care", icon: Sparkles },
  { name: "Fashion & Accessories", href: "/categories/fashion-accessories", icon: Shirt },
  { name: "Home & Kitchen", href: "/categories/home-kitchen", icon: UtensilsCrossed },
  { name: "Health & Wellness", href: "/categories/health-wellness", icon: HeartPulse },
  { name: "Baby & Kids", href: "/categories/baby-kids", icon: Baby },
  { name: "Sports & Outdoors", href: "/categories/sports-outdoors", icon: Dumbbell },
  { name: "Books & Stationery", href: "/categories/books-stationery", icon: BookOpen },
  { name: "Automotive", href: "/categories/automotive", icon: Car },
  { name: "More Categories", href: "/categories", icon: LayoutGrid },
];

/** Short category labels, as shown in the top categories grid. */
export const topCategories: Category[] = [
  { name: "Electronics", href: "/categories/electronics", icon: Headphones },
  { name: "Beauty & Care", href: "/categories/beauty-personal-care", icon: Sparkles },
  { name: "Fashion", href: "/categories/fashion-accessories", icon: Shirt },
  { name: "Home & Kitchen", href: "/categories/home-kitchen", icon: UtensilsCrossed },
  { name: "Health & Wellness", href: "/categories/health-wellness", icon: HeartPulse },
  { name: "Baby & Kids", href: "/categories/baby-kids", icon: Baby },
  { name: "Sports", href: "/categories/sports-outdoors", icon: Dumbbell },
  { name: "Automotive", href: "/categories/automotive", icon: Car },
  { name: "More", href: "/categories", icon: LayoutGrid },
];
