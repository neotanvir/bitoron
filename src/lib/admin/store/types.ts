import type { ProductStatus } from "@/lib/database";
import type { ManualHomepageSection } from "@/lib/homepage/productPlacement";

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
  /** Links to the provider-agnostic MediaAsset row, when the image was uploaded through the media layer. Optional — legacy/mock images won't have one. */
  mediaAssetId?: string;
}

/** Physical dimensions of a product (for shipping calc and packaging). */
export interface ProductDimensions {
  /** Length in centimetres. */
  length: number;
  /** Width in centimetres. */
  width: number;
  /** Height in centimetres. */
  height: number;
}

export type ProductType = "SIMPLE" | "VARIABLE";

export interface ProductAttribute {
  id: string;
  name: string;
  options: string[];
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  price: number;
  compareAtPrice?: number | null;
  cost?: number;
  /** Per-variant override of the product's reseller price — null/undefined means inherit. */
  resellerPrice?: number | null;
  stock: number;
  attributes: Record<string, string>;
  /** Optional variant image URL. Null/undefined means this variant shows the normal product gallery. */
  imageUrl?: string | null;
  /** Links the variant image to the shared media library (MediaAsset), same as ProductImage. */
  mediaAssetId?: string | null;
  /** At most one variant per product is the default; it is pre-selected on the storefront. */
  isDefault?: boolean;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  sku: string;
  /** Optional barcode (EAN/UPC) for scanning at fulfilment. */
  barcode?: string;
  brandId: string | null;
  categoryId: string;
  status: ProductStatus;
  productType?: ProductType;
  attributes?: ProductAttribute[];
  variants?: ProductVariant[];
  cost: number;
  minSellingPrice?: number;
  price: number;
  /** What Bitoron charges a reseller for this product. Nullable — falls back to `cost`. */
  resellerPrice?: number | null;
  isAvailableForCustomers?: boolean;
  isAvailableForResellers?: boolean;
  compareAtPrice: number | null;
  /** On-hand units. */
  stock: number;
  /** Units reserved for pending orders — excluded from available stock. */
  reservedStock?: number;
  /** Low-stock alert threshold (units at or below which the product flags low). */
  reorderLevel: number;
  /** Shipping weight in grams. */
  weight?: number;
  /** Packaged dimensions in centimetres. */
  dimensions?: ProductDimensions;
  /** Free-form tags for discovery, filtering, and merchandising. */
  tags?: string[];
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

// --- Resellers --------------------------------------------------------------

export type ResellerStatus = "PENDING" | "ACTIVE" | "SUSPENDED";

export interface AdminReseller {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  status: ResellerStatus;
  resellerCode?: string | null;
  referralNumber?: string | null;
  referralCode?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  district?: string | null;
  address?: string | null;
  whatsappNumber?: string | null;
  facebookProfile?: string | null;
  walletBalance: number;
  pendingBalance?: number;
  outstandingDue?: number;
  totalSales: number;
  totalEarnings?: number;
  totalWithdrawn: number;
  createdAt: string;
  updatedAt: string;
}

export interface ResellerInput {
  fullName: string;
  email: string;
  phone: string;
  status: ResellerStatus;
  resellerCode?: string | null;
  referralNumber?: string | null;
  referralCode?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  district?: string | null;
  address?: string | null;
  whatsappNumber?: string | null;
  facebookProfile?: string | null;
  walletBalance: number;
  pendingBalance?: number;
  outstandingDue?: number;
  totalSales: number;
  totalEarnings?: number;
  totalWithdrawn: number;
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
  | "HOLD_APPLIED"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "RETURNED"
  | "REFUNDED"
  | "CLOSED";

export interface AdminOrderItem {
  id: string;
  /** null for a custom/manual line not tied to a catalog product. */
  productId: string | null;
  name: string;
  sku?: string | null;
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
  /** Email for order confirmation/receipt. Optional for guest/phone orders. */
  email?: string;
  /** Shipping/delivery address (the primary `address` is kept for back-compat). */
  address: string;
  /** Billing address; falls back to the shipping address when not provided. */
  billingAddress?: string;
  items: AdminOrderItem[];
  shippingCharge: number;
  courier: string;
  /** Courier tracking number once the order is shipped. */
  trackingNumber?: string;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  status: AdminOrderStatus;
  notes: string;
  /** Reseller who attributed the sale; null for direct/non-reseller orders. */
  resellerId?: string | null;
  /** Snapshot of the reseller's name at order time (survives reseller edits). */
  resellerName?: string | null;
  /** Reseller's store/company name, shown distinctly from their personal account name. */
  resellerStoreName?: string | null;
  resellerCode?: string | null;
  referralNumber?: string | null;
  referralCode?: string | null;
  /** Reseller account contact (for deposit-proof review support); null when absent/sentinel. */
  resellerPhone?: string | null;
  resellerEmail?: string | null;
  /** Whether the attributing reseller's wallet currently meets their required security deposit. Null for non-reseller orders. */
  depositStatus?: "PENDING" | "VERIFIED" | null;
  /** The reseller's resolved required security-deposit floor (override → SystemSetting → default). Null for non-reseller orders. */
  requiredSecurityDeposit?: number | null;
  /** Per-order deposit proof-of-payment gate status; null/"NOT_REQUIRED" when no proof was ever needed for this order. */
  depositProofStatus?: "NOT_REQUIRED" | "PENDING_SUBMISSION" | "SUBMITTED" | "VERIFIED" | "REJECTED" | null;
  depositProofUrl?: string | null;
  /** Reseller-entered transaction details accompanying the proof submission. */
  depositProofNote?: string | null;
  depositProofRemarks?: string | null;
  financialStatus?: string | null;
  deliveryCost?: number | null;
  depositRefund?: number | null;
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
  resellerId?: string | null;
  resellerName?: string | null;
  /** Reseller code snapshot. DB field: referralNumber/referralCode — TODO: unify in future migration. */
  resellerCode?: string | null;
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
  /** Configurable delivery zones & charges, managed from admin Settings. */
  delivery: DeliveryConfig;
}

/** Admin-managed delivery configuration per zone. */
export interface DeliveryConfig {
  insideDhaka: DeliveryZone;
  dhakaPeripheral: DeliveryZone;
  outsideDhaka: DeliveryZone;
  /** Whether same-day delivery is offered for eligible Dhaka areas. */
  sameDayAvailable: boolean;
  /** ETA for same-day delivery, e.g. "Today (order before 12 PM)". */
  sameDayEta: string;
}

export interface DeliveryZone {
  /** Delivery charge in BDT. */
  charge: number;
  /** Human-readable ETA, e.g. "1–2 days". */
  eta: string;
}

// --- Root state -------------------------------------------------------------

// --- Coupons ----------------------------------------------------------------

export type CouponType = "PERCENTAGE" | "FIXED";

export interface AdminCoupon {
  id: string;
  code: string;
  type: CouponType;
  /** Percentage (0–100) when type is PERCENTAGE, or a fixed BDT amount when FIXED. */
  value: number;
  /** Minimum cart subtotal required for the coupon to apply, BDT. 0 = none. */
  minPurchase: number;
  /** ISO date string, or null for no expiry. */
  expiresAt: string | null;
  /** Total times the coupon may be redeemed across all customers. 0 = unlimited. */
  usageLimit: number;
  /** Redemptions so far. */
  usedCount: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CouponInput {
  code: string;
  type: CouponType;
  value: number;
  minPurchase: number;
  expiresAt: string | null;
  usageLimit: number;
  active: boolean;
}

// --- Media library ----------------------------------------------------------

export interface MediaAsset {
  id: string;
  /** Stored URL/path of the asset. */
  url: string;
  /** Original file name or provider ID. */
  name: string;
  /** MIME type, e.g. "image/svg+xml". */
  mimeType: string;
  /** File size in bytes (0 when unknown for mock assets). */
  size: number;
  /** Logical folder/album the asset belongs to. */
  folder: string;
  /** ISO timestamp of upload. */
  createdAt: string;
  /** Links to the provider-agnostic MediaAsset row (see src/lib/media/) when uploaded through the media layer. */
  mediaAssetId?: string;
  /** Optional image width in pixels. */
  width?: number | null;
  /** Optional image height in pixels. */
  height?: number | null;
  /** Products currently attached to this asset. */
  attachedProducts?: Array<{ id: string; name: string; slug: string }>;
}

export interface MediaInput {
  url: string;
  name: string;
  mimeType: string;
  size: number;
  folder: string;
  mediaAssetId?: string;
}

// --- Wallets & Withdrawals --------------------------------------------------

export type TransactionType =
  | "PROFIT_EARNED"
  | "WITHDRAWAL_REQUEST"
  | "WITHDRAWAL_PAYOUT"
  | "WITHDRAWAL_REJECTED";

export interface WalletTransaction {
  id: string;
  resellerId: string;
  type: TransactionType;
  amount: number;
  balanceAfter: number;
  description: string;
  referenceId?: string | null;
  createdAt: string;
}

export type WithdrawalStatus = "PENDING" | "APPROVED" | "PAID" | "REJECTED";

export interface WithdrawalRequest {
  id: string;
  resellerId: string;
  resellerName: string;
  amount: number;
  paymentMethod: "BKASH" | "NAGAD" | "BANK";
  accountDetails: string;
  status: WithdrawalStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminState {
  products: AdminProduct[];
  categories: AdminCategory[];
  brands: AdminBrand[];
  users: AdminUser[];
  orders: AdminOrder[];
  resellers: AdminReseller[];
  coupons: AdminCoupon[];
  media: MediaAsset[];
  walletTransactions: WalletTransaction[];
  withdrawals: WithdrawalRequest[];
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
  barcode?: string;
  brandId: string | null;
  categoryId: string;
  status: ProductStatus;
  productType?: ProductType;
  attributes?: ProductAttribute[];
  variants?: ProductVariant[];
  cost: number;
  minSellingPrice?: number;
  price: number;
  resellerPrice?: number | null;
  isAvailableForCustomers?: boolean;
  isAvailableForResellers?: boolean;
  compareAtPrice: number | null;
  stock: number;
  reservedStock?: number;
  reorderLevel: number;
  weight?: number;
  dimensions?: ProductDimensions;
  tags?: string[];
  description: string;
  images: AdminImage[];
  seoTitle: string;
  seoDescription: string;
  /** Homepage rail membership; omitted leaves existing placements untouched. */
  homepagePlacements?: Array<{
    section: ManualHomepageSection;
    enabled: boolean;
    priority?: string | number;
  }>;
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
