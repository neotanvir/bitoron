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
  { label: "Blog", href: "/blog" },
  { label: "Contact Us", href: "/contact" },
];

/** Full category names, as shown in the sidebar list. */
export const sidebarCategories: Category[] = [
  { name: "Electronics", href: "/categories/electronics", icon: Headphones, image: "/categories/electronics.svg" },
  { name: "Beauty & Personal Care", href: "/categories/beauty-personal-care", icon: Sparkles, image: "/categories/beauty-personal-care.svg" },
  { name: "Fashion & Accessories", href: "/categories/fashion-accessories", icon: Shirt, image: "/categories/fashion-accessories.svg" },
  { name: "Home & Kitchen", href: "/categories/home-kitchen", icon: UtensilsCrossed, image: "/categories/home-kitchen.svg" },
  { name: "Health & Wellness", href: "/categories/health-wellness", icon: HeartPulse, image: "/categories/health-wellness.svg" },
  { name: "Baby & Kids", href: "/categories/baby-kids", icon: Baby, image: "/categories/baby-kids.svg" },
  { name: "Sports & Outdoors", href: "/categories/sports-outdoors", icon: Dumbbell, image: "/categories/sports-outdoors.svg" },
  { name: "Books & Stationery", href: "/categories/books-stationery", icon: BookOpen, image: "/categories/books-stationery.svg" },
  { name: "Automotive", href: "/categories/automotive", icon: Car, image: "/categories/automotive.svg" },
  { name: "Foods & Organic", href: "/categories/foods", icon: UtensilsCrossed, image: "/categories/foods.svg" },
  { name: "Raw Honey", href: "/categories/honey", icon: Sparkles, image: "/categories/honey.svg" },
  { name: "More Categories", href: "/categories", icon: LayoutGrid },
];

/** Short category labels, as shown in the top categories grid. */
export const topCategories: Category[] = [
  { name: "Electronics", href: "/categories/electronics", icon: Headphones, image: "/categories/electronics.svg" },
  { name: "Beauty & Care", href: "/categories/beauty-personal-care", icon: Sparkles, image: "/categories/beauty-personal-care.svg" },
  { name: "Fashion", href: "/categories/fashion-accessories", icon: Shirt, image: "/categories/fashion-accessories.svg" },
  { name: "Home & Kitchen", href: "/categories/home-kitchen", icon: UtensilsCrossed, image: "/categories/home-kitchen.svg" },
  { name: "Health & Wellness", href: "/categories/health-wellness", icon: HeartPulse, image: "/categories/health-wellness.svg" },
  { name: "Baby & Kids", href: "/categories/baby-kids", icon: Baby, image: "/categories/baby-kids.svg" },
  { name: "Sports", href: "/categories/sports-outdoors", icon: Dumbbell, image: "/categories/sports-outdoors.svg" },
  { name: "Automotive", href: "/categories/automotive", icon: Car, image: "/categories/automotive.svg" },
  { name: "Foods & Organic", href: "/categories/foods", icon: UtensilsCrossed, image: "/categories/foods.svg" },
  { name: "Raw Honey", href: "/categories/honey", icon: Sparkles, image: "/categories/honey.svg" },
  { name: "More", href: "/categories", icon: LayoutGrid },
];
