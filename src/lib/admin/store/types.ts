import type { ProductStatus } from "@/lib/database";

/**
 * Editable, UI-facing entity shapes for the admin content-management store.
 *
 * These are intentionally flatter than the domain models in `@/lib/database`
 * (e.g. `AdminProduct` folds Product + default Variant + Inventory into one
 * record) because the admin forms edit them as a single unit. The store's
 * service layer is the seam: a later Prisma-backed implementation maps these
 * inputs onto the real models without any component changes.
 *
 * Dates are stored as ISO strings so the whole state serializes cleanly to
 * localStorage.
 */

export type UserStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED";
export type UserRole = "SUPER_ADMIN" | "ADMIN" | "MANAGER" | "RESELLER" | "CUSTOMER";

export interface AdminImage {
  id: string;
  url: string;
  name: string;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brandId: string | null;
  categoryId: string;
  status: ProductStatus;
  cost: number;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  reorderLevel: number;
  description: string;
  images: AdminImage[];
  seoTitle: string;
  seoDescription: string;
  ratingAverage: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  parentId: string | null;
  position: number;
}

export interface AdminBrand {
  id: string;
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: UserStatus;
  role: UserRole;
  avatarUrl: string | null;
  createdAt: string;
}

// --- Orders -----------------------------------------------------------------

export type OrderSource =
  | "WEBSITE"
  | "ADMIN"
  | "RESELLER"
  | "FACEBOOK"
  | "WHATSAPP"
  | "PHONE";

export type OrderPaymentMethod = "COD" | "BKASH" | "NAGAD" | "CARD" | "BANK";
export type OrderPaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";
export type AdminOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED"
  | "REFUNDED";

export interface AdminOrderItem {
  id: string;
  /** null for a custom/manual line not tied to a catalog product. */
  productId: string | null;
  name: string;
  quantity: number;
  price: number;
  discount: number;
}

export interface AdminOrder {
  id: string;
  orderNumber: string;
  source: OrderSource;
  /** null for a guest order. */
  customerId: string | null;
  customerName: string;
  phone: string;
  address: string;
  items: AdminOrderItem[];
  shippingCharge: number;
  courier: string;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  status: AdminOrderStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderInput {
  source: OrderSource;
  customerId: string | null;
  customerName: string;
  phone: string;
  address: string;
  items: AdminOrderItem[];
  shippingCharge: number;
  courier: string;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  status: AdminOrderStatus;
  notes: string;
}

/** Line subtotal for an order item (never negative). */
export function orderItemTotal(item: AdminOrderItem): number {
  return Math.max(0, item.price * item.quantity - item.discount);
}

export function orderSubtotal(items: AdminOrderItem[]): number {
  return items.reduce((sum, item) => sum + orderItemTotal(item), 0);
}

export function orderGrandTotal(order: Pick<AdminOrder, "items" | "shippingCharge">): number {
  return orderSubtotal(order.items) + order.shippingCharge;
}

// --- Homepage ---------------------------------------------------------------

export type HomepageSectionType =
  | "HERO"
  | "PROMO_BANNERS"
  | "FLASH_SALE"
  | "TRENDING_PRODUCTS"
  | "NEW_ARRIVALS"
  | "BEST_SELLERS"
  | "FEATURED_CATEGORIES"
  | "BRAND_SHOWCASE"
  | "FEATURED_COLLECTIONS"
  | "PROMOTIONAL_BLOCKS"
  | "TESTIMONIALS"
  | "NEWSLETTER"
  | "FAQ";

export interface LinkRef {
  label: string;
  href: string;
}

export interface HomepageSchedule {
  /** ISO date (yyyy-mm-dd) or null for "always". */
  startAt: string | null;
  endAt: string | null;
}

export interface HeroContent {
  headline: string;
  subheadline: string;
  imageUrl: string;
  primaryCta: LinkRef;
  secondaryCta: LinkRef;
}

export interface BannerItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  cta: LinkRef;
}

export interface CollectionItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  cta: LinkRef;
}

export interface PromoBlockItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  background: string;
  cta: LinkRef;
}

export interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  quote: string;
  rating: number;
  initials: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface NewsletterContent {
  heading: string;
  subheading: string;
  placeholder: string;
  buttonLabel: string;
}

export interface FlashSaleContent {
  productIds: string[];
  endsAt: string | null;
  badgeLabel: string;
}

/**
 * Per-section content, discriminated by `type`. The section's `type` is derived
 * from `content.type`, so editors can `switch (section.content.type)` and get
 * exhaustive narrowing.
 */
export type HomepageSectionContent =
  | { type: "HERO"; hero: HeroContent }
  | { type: "PROMO_BANNERS"; banners: BannerItem[] }
  | { type: "FLASH_SALE"; flashSale: FlashSaleContent }
  | { type: "TRENDING_PRODUCTS"; productIds: string[] }
  | { type: "NEW_ARRIVALS"; productIds: string[] }
  | { type: "BEST_SELLERS"; productIds: string[] }
  | { type: "FEATURED_CATEGORIES"; categoryIds: string[] }
  | { type: "BRAND_SHOWCASE"; brandIds: string[] }
  | { type: "FEATURED_COLLECTIONS"; collections: CollectionItem[] }
  | { type: "PROMOTIONAL_BLOCKS"; blocks: PromoBlockItem[] }
  | { type: "TESTIMONIALS"; testimonials: TestimonialItem[] }
  | { type: "NEWSLETTER"; newsletter: NewsletterContent }
  | { type: "FAQ"; faqs: FaqItem[] };

export interface HomepageSection {
  id: string;
  title: string;
  subtitle: string;
  enabled: boolean;
  position: number;
  schedule: HomepageSchedule;
  content: HomepageSectionContent;
}

export interface HomepageConfig {
  sections: HomepageSection[];
}

// --- Settings ---------------------------------------------------------------

export interface StoreSettings {
  storeName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  address: string;
  currency: string;
  currencySymbol: string;
  logoUrl: string;
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  freeShippingThreshold: number;
  codEnabled: boolean;
  onlinePaymentEnabled: boolean;
  guestCheckoutEnabled: boolean;
  maintenanceMode: boolean;
}

// --- Root state -------------------------------------------------------------

export interface AdminState {
  products: AdminProduct[];
  categories: AdminCategory[];
  brands: AdminBrand[];
  users: AdminUser[];
  orders: AdminOrder[];
  homepage: HomepageConfig;
  settings: StoreSettings;
}

// --- Service inputs ---------------------------------------------------------
//
// What the forms submit. The service maps these to entities (assigning ids,
// timestamps, computed fields) — the boundary a Prisma implementation replaces.

export interface ProductInput {
  name: string;
  slug: string;
  sku: string;
  brandId: string | null;
  categoryId: string;
  status: ProductStatus;
  cost: number;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  reorderLevel: number;
  description: string;
  images: AdminImage[];
  seoTitle: string;
  seoDescription: string;
}

export interface CategoryInput {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  parentId: string | null;
}

export interface BrandInput {
  name: string;
  slug: string;
  description: string;
  logoUrl: string | null;
}

export interface UserInput {
  name: string;
  email: string;
  phone: string;
  status: UserStatus;
  role: UserRole;
}
