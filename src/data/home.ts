import {
  Wallet,
  TrendingUp,
  Truck,
  ShieldCheck,
  Headset,
  Users,
  Package,
  Share2,
  ShoppingCart,
  BadgeDollarSign,
  UserPlus,
  CreditCard,
  RotateCcw,
} from "lucide-react";
import { allProducts } from "@/data/products";
import type {
  FeatureHighlight,
  Product,
  Stat,
  Step,
  Testimonial,
  TrustBadge,
} from "@/lib/types";

export const featureHighlights: FeatureHighlight[] = [
  { title: "No Investment", description: "No need to buy stock", icon: Wallet },
  { title: "High Profit", description: "Earn up to 40% profit", icon: TrendingUp },
  { title: "Fast Delivery", description: "All over Bangladesh", icon: Truck },
  { title: "Trusted Platform", description: "10,000+ Resellers", icon: Users },
  { title: "24/7 Support", description: "We are always here", icon: Headset },
];

/**
 * Homepage "Trending" strip — top sellers from the shared demo catalog, ranked
 * by units sold. Derived rather than hand-listed so it can never drift from
 * the catalog shown on /products.
 */
export const trendingProducts: Product[] = [...allProducts]
  .sort((a, b) => b.soldCount - a.soldCount)
  .slice(0, 12);

export const platformStats: Stat[] = [
  { label: "Active Resellers", value: "10,000+", icon: Users },
  { label: "Orders Delivered", value: "500,000+", icon: Package },
  { label: "Products", value: "5,000+", icon: ShoppingCart },
  { label: "Average Profit", value: "40%", icon: TrendingUp },
  { label: "Happy Resellers", value: "99%", icon: ShieldCheck },
];

export const howItWorksSteps: Step[] = [
  {
    number: "01",
    title: "Join Free",
    description: "Register as a reseller in few minutes",
    icon: UserPlus,
  },
  {
    number: "02",
    title: "Choose Products",
    description: "Browse and select products to sell",
    icon: Package,
  },
  {
    number: "03",
    title: "Share & Promote",
    description: "Share with your friends & customers",
    icon: Share2,
  },
  {
    number: "04",
    title: "Get Orders",
    description: "Customer places order from you",
    icon: ShoppingCart,
  },
  {
    number: "05",
    title: "We Deliver",
    description: "We pack and deliver to your customer",
    icon: Truck,
  },
  {
    number: "06",
    title: "You Earn",
    description: "You earn profit on every sale",
    icon: BadgeDollarSign,
  },
];

export const testimonials: Testimonial[] = [
  {
    name: "Tanvir Ahmed",
    role: "Top Reseller",
    quote:
      "Bitoron.bd changed my life! I started with zero investment and now earning 50,000+ monthly. Highly recommended!",
    rating: 4.5,
    initials: "TA",
  },
  {
    name: "Nusrat Jahan",
    role: "Beauty Influencer",
    quote:
      "The product quality and support are excellent. My customers are happy and so am I. Thank you Bitoron!",
    rating: 5,
    initials: "NJ",
  },
  {
    name: "Rafiqul Islam",
    role: "Student",
    quote:
      "As a student, this is the perfect way to earn. Easy process and good profit margin. Love it!",
    rating: 4.5,
    initials: "RI",
  },
];

export const trustBadges: TrustBadge[] = [
  { title: "100% Secure Payment", description: "Multiple payment options", icon: CreditCard },
  { title: "Easy Return Policy", description: "Hassle free returns", icon: RotateCcw },
  { title: "Quality Guarantee", description: "100% quality products", icon: ShieldCheck },
  { title: "Dedicated Support", description: "24/7 customer support", icon: Headset },
];
