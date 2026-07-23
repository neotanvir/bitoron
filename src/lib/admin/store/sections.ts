import {
  Award,
  FolderTree,
  GalleryHorizontalEnd,
  HelpCircle,
  Image,
  LayoutGrid,
  LayoutTemplate,
  Mail,
  Quote,
  Sparkles,
  Tag,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { HomepageSectionType } from "./types";

interface SectionMeta {
  label: string;
  description: string;
  icon: LucideIcon;
}

/** Presentation metadata for each homepage section type (manager list + editors). */
export const HOMEPAGE_SECTION_META: Record<HomepageSectionType, SectionMeta> = {
  HERO: { label: "Hero", description: "Headline banner with call-to-action buttons", icon: Image },
  PROMO_BANNERS: {
    label: "Promotional Banners",
    description: "Rotating banner cards",
    icon: GalleryHorizontalEnd,
  },
  FLASH_SALE: { label: "Flash Sale", description: "Time-limited discounted products", icon: Zap },
  TRENDING_PRODUCTS: {
    label: "Trending Products",
    description: "Curated trending product rail",
    icon: TrendingUp,
  },
  NEW_ARRIVALS: {
    label: "New Arrivals",
    description: "Recently added products",
    icon: Sparkles,
  },
  BEST_SELLERS: { label: "Best Sellers", description: "Top-selling products", icon: Award },
  FEATURED_CATEGORIES: {
    label: "Featured Categories",
    description: "Category shortcuts grid",
    icon: FolderTree,
  },
  BRAND_SHOWCASE: { label: "Brand Showcase", description: "Featured brands strip", icon: Tag },
  FEATURED_COLLECTIONS: {
    label: "Featured Collections",
    description: "Curated collection cards",
    icon: LayoutGrid,
  },
  PROMOTIONAL_BLOCKS: {
    label: "Promotional Blocks",
    description: "Large call-to-action blocks",
    icon: LayoutTemplate,
  },
  TESTIMONIALS: { label: "Testimonials", description: "Customer & reseller quotes", icon: Quote },
  NEWSLETTER: { label: "Newsletter", description: "Email signup band", icon: Mail },
  FAQ: { label: "FAQ", description: "Frequently asked questions", icon: HelpCircle },
};
