import { trendingProducts } from "@/data/home";
import type {
  FilterOption,
  PriceRangeOption,
  Product,
  SortOption,
} from "@/lib/types";

const categoryLabels: Record<string, string> = {
  electronics: "Electronics",
  "beauty-personal-care": "Beauty & Personal Care",
  "fashion-accessories": "Fashion & Accessories",
  "home-kitchen": "Home & Kitchen",
  "health-wellness": "Health & Wellness",
  "sports-outdoors": "Sports & Outdoors",
};

const additionalProducts: Product[] = [
  {
    id: "smart-fitness-band",
    name: "Smart Fitness Band X2",
    brand: "AuraTech",
    categorySlug: "electronics",
    price: 990,
    originalPrice: 1290,
    discountPercent: 23,
    profit: 300,
    rating: 4.5,
    reviewCount: 88,
    soldCount: 210,
    inStock: true,
    tone: "sky",
  },
  {
    id: "bluetooth-speaker-mini",
    name: "Bluetooth Speaker Mini",
    brand: "SoundPro",
    categorySlug: "electronics",
    price: 750,
    originalPrice: 950,
    discountPercent: 21,
    profit: 200,
    rating: 4.4,
    reviewCount: 64,
    soldCount: 150,
    inStock: true,
    tone: "violet",
  },
  {
    id: "herbal-face-serum",
    name: "Herbal Glow Face Serum",
    brand: "GlowUp",
    categorySlug: "beauty-personal-care",
    price: 480,
    originalPrice: 600,
    discountPercent: 20,
    profit: 150,
    rating: 4.6,
    reviewCount: 140,
    soldCount: 400,
    inStock: true,
    tone: "rose",
  },
  {
    id: "matte-lipstick-set",
    name: "Matte Lipstick Set (6pc)",
    brand: "GlowUp",
    categorySlug: "beauty-personal-care",
    price: 620,
    originalPrice: 800,
    discountPercent: 23,
    profit: 180,
    rating: 4.3,
    reviewCount: 72,
    soldCount: 190,
    inStock: false,
    tone: "rose",
  },
  {
    id: "denim-jacket-unisex",
    name: "Denim Jacket Unisex",
    brand: "Chic Carry",
    categorySlug: "fashion-accessories",
    price: 1350,
    originalPrice: 1700,
    discountPercent: 21,
    profit: 400,
    rating: 4.2,
    reviewCount: 45,
    soldCount: 95,
    inStock: true,
    tone: "amber",
  },
  {
    id: "leather-wallet-men",
    name: "Genuine Leather Wallet",
    brand: "Chic Carry",
    categorySlug: "fashion-accessories",
    price: 590,
    originalPrice: 750,
    discountPercent: 21,
    profit: 170,
    rating: 4.5,
    reviewCount: 110,
    soldCount: 260,
    inStock: true,
    tone: "amber",
  },
  {
    id: "nonstick-cookware-set",
    name: "Nonstick Cookware Set (5pc)",
    brand: "HomeEase",
    categorySlug: "home-kitchen",
    price: 1890,
    originalPrice: 2400,
    discountPercent: 21,
    profit: 500,
    rating: 4.7,
    reviewCount: 98,
    soldCount: 210,
    inStock: true,
    tone: "emerald",
  },
  {
    id: "led-desk-lamp",
    name: "LED Desk Lamp with USB",
    brand: "Ambience",
    categorySlug: "home-kitchen",
    price: 620,
    originalPrice: 800,
    discountPercent: 23,
    profit: 190,
    rating: 4.4,
    reviewCount: 58,
    soldCount: 130,
    inStock: true,
    tone: "violet",
  },
  {
    id: "vitamin-c-tablets",
    name: "Vitamin C Effervescent Tablets",
    brand: "VitaCare",
    categorySlug: "health-wellness",
    price: 390,
    originalPrice: 480,
    discountPercent: 19,
    profit: 110,
    rating: 4.6,
    reviewCount: 132,
    soldCount: 350,
    inStock: true,
    tone: "emerald",
  },
  {
    id: "digital-bp-monitor",
    name: "Digital Blood Pressure Monitor",
    brand: "VitaCare",
    categorySlug: "health-wellness",
    price: 1650,
    originalPrice: 2100,
    discountPercent: 21,
    profit: 450,
    rating: 4.5,
    reviewCount: 76,
    soldCount: 140,
    inStock: false,
    tone: "sky",
  },
  {
    id: "yoga-mat-premium",
    name: "Premium Yoga Mat",
    brand: "FitPro",
    categorySlug: "sports-outdoors",
    price: 690,
    originalPrice: 890,
    discountPercent: 22,
    profit: 200,
    rating: 4.3,
    reviewCount: 54,
    soldCount: 120,
    inStock: true,
    tone: "emerald",
  },
  {
    id: "adjustable-dumbbell-set",
    name: "Adjustable Dumbbell Set",
    brand: "FitPro",
    categorySlug: "sports-outdoors",
    price: 2450,
    originalPrice: 2990,
    discountPercent: 18,
    profit: 600,
    rating: 4.7,
    reviewCount: 40,
    soldCount: 70,
    inStock: true,
    tone: "orange",
  },
];

/** Full mock catalog for the product listing page — trending products plus the additional items above. */
export const allProducts: Product[] = [...trendingProducts, ...additionalProducts];

export const priceRanges: PriceRangeOption[] = [
  { id: "under-500", label: "Under ৳500", min: 0, max: 500 },
  { id: "500-1000", label: "৳500 - ৳1000", min: 500, max: 1000 },
  { id: "1000-2000", label: "৳1000 - ৳2000", min: 1000, max: 2000 },
  { id: "2000-plus", label: "৳2000 & above", min: 2000, max: null },
];

export const ratingThresholds = [4, 3, 2] as const;

export const sortOptions: SortOption[] = [
  { id: "popular", label: "Most Popular" },
  { id: "price-asc", label: "Price: Low to High" },
  { id: "price-desc", label: "Price: High to Low" },
  { id: "rating", label: "Top Rated" },
  { id: "newest", label: "Newest" },
];

function buildCategoryOptions(products: Product[]): FilterOption[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.categorySlug, (counts.get(product.categorySlug) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ id, label: categoryLabels[id] ?? id, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function buildBrandOptions(products: Product[]): FilterOption[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.brand, (counts.get(product.brand) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ id, label: id, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export const categoryOptions: FilterOption[] = buildCategoryOptions(allProducts);
export const brandOptions: FilterOption[] = buildBrandOptions(allProducts);

export const availabilityOptions: FilterOption[] = [
  {
    id: "in-stock",
    label: "In Stock",
    count: allProducts.filter((product) => product.inStock).length,
  },
  {
    id: "out-of-stock",
    label: "Out of Stock",
    count: allProducts.filter((product) => !product.inStock).length,
  },
];
