import type {
  Brand,
  Category,
  Coupon,
  Inventory,
  Notification,
  Order,
  Product,
  ProductVariant,
  Reseller,
  Review,
  User,
  Wallet,
  Withdrawal,
} from "@/lib/database";
import type { LowStockItem } from "./types";

/**
 * Seed data for the admin dashboard. Domain-shaped (typed with the models in
 * `src/lib/database`) so it can be served through the repository interfaces
 * exactly as a Prisma-backed implementation would. Read-only.
 */

const NOW = new Date("2026-07-20T10:00:00Z").getTime();
const DAY = 86_400_000;
function daysAgo(n: number): Date {
  return new Date(NOW - n * DAY);
}

// --- Brands ----------------------------------------------------------------

function brand(id: string, name: string, slug: string): Brand {
  return {
    id,
    name,
    slug,
    logoUrl: null,
    description: null,
    createdAt: daysAgo(140),
    updatedAt: daysAgo(30),
  };
}

export const mockBrands: Brand[] = [
  brand("brand_auratech", "AuraTech", "auratech"),
  brand("brand_soundpro", "SoundPro", "soundpro"),
  brand("brand_glowup", "GlowUp", "glowup"),
  brand("brand_chiccarry", "Chic Carry", "chic-carry"),
  brand("brand_homeease", "HomeEase", "homeease"),
  brand("brand_vitacare", "VitaCare", "vitacare"),
];

// --- Categories ------------------------------------------------------------

function category(id: string, name: string, slug: string, position: number): Category {
  return {
    id,
    name,
    slug,
    parentId: null,
    description: null,
    imageUrl: null,
    position,
    createdAt: daysAgo(140),
    updatedAt: daysAgo(45),
  };
}

export const mockCategories: Category[] = [
  category("cat_electronics", "Electronics", "electronics", 1),
  category("cat_beauty", "Beauty & Personal Care", "beauty-personal-care", 2),
  category("cat_fashion", "Fashion & Accessories", "fashion-accessories", 3),
  category("cat_home", "Home & Kitchen", "home-kitchen", 4),
  category("cat_health", "Health & Wellness", "health-wellness", 5),
  category("cat_sports", "Sports & Outdoors", "sports-outdoors", 6),
];

// --- Products --------------------------------------------------------------

interface ProductSeed {
  id: string;
  name: string;
  slug: string;
  brandId: string;
  categoryId: string;
  price: number;
  compareAtPrice: number;
  cost: number;
  rating: number;
  ratingCount: number;
  status?: Product["status"];
}

function product(seed: ProductSeed): Product {
  return {
    id: seed.id,
    name: seed.name,
    slug: seed.slug,
    description: null,
    brandId: seed.brandId,
    categoryId: seed.categoryId,
    status: seed.status ?? "ACTIVE",
    price: seed.price,
    compareAtPrice: seed.compareAtPrice,
    cost: seed.cost,
    ratingAverage: seed.rating,
    ratingCount: seed.ratingCount,
    publishedAt: daysAgo(90),
    createdAt: daysAgo(90),
    updatedAt: daysAgo(10),
  };
}

export const mockProducts: Product[] = [
  product({ id: "prod_watch", name: "T900 Ultra Smart Watch", slug: "t900-ultra-smart-watch", brandId: "brand_auratech", categoryId: "cat_electronics", price: 1450, compareAtPrice: 1800, cost: 900, rating: 4.8, ratingCount: 120 }),
  product({ id: "prod_earbuds", name: "Pro Wireless Earbuds", slug: "pro-wireless-earbuds", brandId: "brand_soundpro", categoryId: "cat_electronics", price: 950, compareAtPrice: 1350, cost: 550, rating: 4.9, ratingCount: 150 }),
  product({ id: "prod_serum", name: "Herbal Glow Face Serum", slug: "herbal-glow-face-serum", brandId: "brand_glowup", categoryId: "cat_beauty", price: 480, compareAtPrice: 600, cost: 330, rating: 4.6, ratingCount: 140 }),
  product({ id: "prod_lipstick", name: "Matte Lipstick Set (6pc)", slug: "matte-lipstick-set", brandId: "brand_glowup", categoryId: "cat_beauty", price: 620, compareAtPrice: 800, cost: 440, rating: 4.3, ratingCount: 72, status: "OUT_OF_STOCK" }),
  product({ id: "prod_bag", name: "Ladies Hand Bag", slug: "ladies-hand-bag", brandId: "brand_chiccarry", categoryId: "cat_fashion", price: 850, compareAtPrice: 1050, cost: 650, rating: 4.6, ratingCount: 80 }),
  product({ id: "prod_wallet", name: "Genuine Leather Wallet", slug: "genuine-leather-wallet", brandId: "brand_chiccarry", categoryId: "cat_fashion", price: 590, compareAtPrice: 750, cost: 420, rating: 4.5, ratingCount: 110 }),
  product({ id: "prod_cookware", name: "Nonstick Cookware Set (5pc)", slug: "nonstick-cookware-set", brandId: "brand_homeease", categoryId: "cat_home", price: 1890, compareAtPrice: 2400, cost: 1390, rating: 4.7, ratingCount: 98 }),
  product({ id: "prod_blender", name: "Portable Juicer Blender", slug: "portable-juicer-blender", brandId: "brand_homeease", categoryId: "cat_home", price: 890, compareAtPrice: 1150, cost: 630, rating: 4.8, ratingCount: 130 }),
  product({ id: "prod_vitc", name: "Vitamin C Effervescent Tablets", slug: "vitamin-c-effervescent-tablets", brandId: "brand_vitacare", categoryId: "cat_health", price: 390, compareAtPrice: 480, cost: 280, rating: 4.6, ratingCount: 132 }),
  product({ id: "prod_bp", name: "Digital Blood Pressure Monitor", slug: "digital-blood-pressure-monitor", brandId: "brand_vitacare", categoryId: "cat_health", price: 1650, compareAtPrice: 2100, cost: 1200, rating: 4.5, ratingCount: 76, status: "DRAFT" }),
];

// --- Product variants & inventory -------------------------------------------
//
// Per docs/database/decisions.md #8, every product has exactly one default
// variant (no real options yet), which is where SKU and stock actually live.
// IDs/SKUs/quantities for the low-stock items match `mockLowStock` below.

interface VariantSeed {
  id: string;
  productId: string;
  sku: string;
  quantity: number;
  reorderLevel: number;
}

function defaultVariant(seed: VariantSeed): ProductVariant {
  return {
    id: seed.id,
    productId: seed.productId,
    sku: seed.sku,
    name: "Default",
    attributes: {},
    price: null,
    compareAtPrice: null,
    cost: null,
    position: 0,
    createdAt: daysAgo(90),
    updatedAt: daysAgo(10),
  };
}

function inventoryFor(seed: VariantSeed): Inventory {
  return {
    id: `inv_${seed.id.replace(/^var_/, "")}`,
    variantId: seed.id,
    quantity: seed.quantity,
    reserved: 0,
    reorderLevel: seed.reorderLevel,
    warehouseCode: null,
    createdAt: daysAgo(90),
    updatedAt: daysAgo(1),
  };
}

const variantSeeds: VariantSeed[] = [
  { id: "var_watch", productId: "prod_watch", sku: "AUR-WCH-001", quantity: 45, reorderLevel: 15 },
  { id: "var_earbuds", productId: "prod_earbuds", sku: "SND-EAR-001", quantity: 60, reorderLevel: 20 },
  { id: "var_serum", productId: "prod_serum", sku: "GLW-SRM-30", quantity: 7, reorderLevel: 15 },
  { id: "var_lipstick", productId: "prod_lipstick", sku: "GLW-LIP-6", quantity: 0, reorderLevel: 10 },
  { id: "var_bag", productId: "prod_bag", sku: "CHC-BAG-01", quantity: 5, reorderLevel: 12 },
  { id: "var_wallet", productId: "prod_wallet", sku: "CHC-WAL-001", quantity: 38, reorderLevel: 10 },
  { id: "var_cookware", productId: "prod_cookware", sku: "HME-CKW-005", quantity: 22, reorderLevel: 10 },
  { id: "var_blender", productId: "prod_blender", sku: "HME-BLN-001", quantity: 30, reorderLevel: 10 },
  { id: "var_vitc", productId: "prod_vitc", sku: "VIT-VTC-001", quantity: 80, reorderLevel: 20 },
  { id: "var_bp", productId: "prod_bp", sku: "VIT-BP-01", quantity: 3, reorderLevel: 8 },
];

export const mockProductVariants: ProductVariant[] = variantSeeds.map(defaultVariant);
export const mockInventory: Inventory[] = variantSeeds.map(inventoryFor);

// --- Customers (users) -----------------------------------------------------

interface CustomerSeed {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAgo: number;
  status?: User["status"];
  verified?: boolean;
}

function customer(seed: CustomerSeed): User {
  return {
    id: seed.id,
    email: seed.email,
    emailVerifiedAt: seed.verified === false ? null : daysAgo(seed.createdAgo),
    phone: seed.phone,
    name: seed.name,
    passwordHash: null,
    avatarUrl: null,
    status: seed.status ?? "ACTIVE",
    createdAt: daysAgo(seed.createdAgo),
    updatedAt: daysAgo(2),
  };
}

export const mockCustomers: User[] = [
  customer({ id: "usr_tanvir", name: "Tanvir Ahmed", email: "tanvir@example.com", phone: "01711000001", createdAgo: 60 }),
  customer({ id: "usr_nusrat", name: "Nusrat Jahan", email: "nusrat@example.com", phone: "01711000002", createdAgo: 52 }),
  customer({ id: "usr_rafiq", name: "Rafiqul Islam", email: "rafiq@example.com", phone: "01711000003", createdAgo: 40 }),
  customer({ id: "usr_sadia", name: "Sadia Akter", email: "sadia@example.com", phone: "01711000004", createdAgo: 33 }),
  customer({ id: "usr_hasan", name: "Hasan Mahmud", email: "hasan@example.com", phone: "01711000005", createdAgo: 25, verified: false }),
  customer({ id: "usr_farhana", name: "Farhana Kabir", email: "farhana@example.com", phone: "01711000006", createdAgo: 18 }),
  customer({ id: "usr_imran", name: "Imran Hossain", email: "imran@example.com", phone: "01711000007", createdAgo: 12 }),
  customer({ id: "usr_priya", name: "Priya Das", email: "priya@example.com", phone: "01711000008", createdAgo: 7 }),
  customer({ id: "usr_jamal", name: "Jamal Uddin", email: "jamal@example.com", phone: "01711000009", createdAgo: 4, status: "SUSPENDED" }),
  customer({ id: "usr_mim", name: "Mim Chowdhury", email: "mim@example.com", phone: "01711000010", createdAgo: 1 }),
];

// --- Resellers -------------------------------------------------------------

interface ResellerSeed {
  id: string;
  userId: string;
  storeName: string;
  storeSlug: string;
  status: Reseller["status"];
  rate: number;
  approvedAgo: number | null;
}

function reseller(seed: ResellerSeed): Reseller {
  return {
    id: seed.id,
    userId: seed.userId,
    storeName: seed.storeName,
    storeSlug: seed.storeSlug,
    status: seed.status,
    commissionRate: seed.rate,
    approvedAt: seed.approvedAgo === null ? null : daysAgo(seed.approvedAgo),
    createdAt: daysAgo(seed.approvedAgo ?? 5),
    updatedAt: daysAgo(3),
  };
}

export const mockResellers: Reseller[] = [
  reseller({ id: "res_tanvir", userId: "usr_tanvir", storeName: "Tanvir's Store", storeSlug: "tanvirs-store", status: "ACTIVE", rate: 12, approvedAgo: 55 }),
  reseller({ id: "res_nusrat", userId: "usr_nusrat", storeName: "Glow by Nusrat", storeSlug: "glow-by-nusrat", status: "ACTIVE", rate: 15, approvedAgo: 48 }),
  reseller({ id: "res_rafiq", userId: "usr_rafiq", storeName: "Rafiq Mart", storeSlug: "rafiq-mart", status: "ACTIVE", rate: 10, approvedAgo: 35 }),
  reseller({ id: "res_farhana", userId: "usr_farhana", storeName: "Farhana Boutique", storeSlug: "farhana-boutique", status: "SUSPENDED", rate: 12, approvedAgo: 16 }),
  reseller({ id: "res_imran", userId: "usr_imran", storeName: "Imran Deals", storeSlug: "imran-deals", status: "PENDING", rate: 10, approvedAgo: null }),
  reseller({ id: "res_priya", userId: "usr_priya", storeName: "Priya Picks", storeSlug: "priya-picks", status: "PENDING", rate: 10, approvedAgo: null }),
];

// --- Wallets ---------------------------------------------------------------

function wallet(id: string, resellerId: string, balance: number, pending: number): Wallet {
  return {
    id,
    resellerId,
    balance,
    pendingBalance: pending,
    currency: "BDT",
    createdAt: daysAgo(55),
    updatedAt: daysAgo(1),
  };
}

export const mockWallets: Wallet[] = [
  wallet("wal_tanvir", "res_tanvir", 18400, 2600),
  wallet("wal_nusrat", "res_nusrat", 24200, 3100),
  wallet("wal_rafiq", "res_rafiq", 9600, 1200),
  wallet("wal_farhana", "res_farhana", 4300, 0),
  wallet("wal_imran", "res_imran", 0, 0),
  wallet("wal_priya", "res_priya", 0, 0),
];

// --- Withdrawals -----------------------------------------------------------

interface WithdrawalSeed {
  id: string;
  resellerId: string;
  walletId: string;
  amount: number;
  status: Withdrawal["status"];
  method: Withdrawal["method"];
  requestedAgo: number;
  processedAgo: number | null;
}

function withdrawal(seed: WithdrawalSeed): Withdrawal {
  return {
    id: seed.id,
    resellerId: seed.resellerId,
    walletId: seed.walletId,
    amount: seed.amount,
    status: seed.status,
    method: seed.method,
    destination: { account: "•••• 4821" },
    requestedAt: daysAgo(seed.requestedAgo),
    processedAt: seed.processedAgo === null ? null : daysAgo(seed.processedAgo),
    note: null,
    createdAt: daysAgo(seed.requestedAgo),
    updatedAt: daysAgo(seed.processedAgo ?? seed.requestedAgo),
  };
}

export const mockWithdrawals: Withdrawal[] = [
  withdrawal({ id: "wd_1", resellerId: "res_tanvir", walletId: "wal_tanvir", amount: 5000, status: "COMPLETED", method: "BKASH", requestedAgo: 20, processedAgo: 18 }),
  withdrawal({ id: "wd_2", resellerId: "res_nusrat", walletId: "wal_nusrat", amount: 8000, status: "COMPLETED", method: "BANK_TRANSFER", requestedAgo: 14, processedAgo: 12 }),
  withdrawal({ id: "wd_3", resellerId: "res_rafiq", walletId: "wal_rafiq", amount: 3000, status: "PROCESSING", method: "NAGAD", requestedAgo: 3, processedAgo: null }),
  withdrawal({ id: "wd_4", resellerId: "res_tanvir", walletId: "wal_tanvir", amount: 4000, status: "REQUESTED", method: "BKASH", requestedAgo: 1, processedAgo: null }),
  withdrawal({ id: "wd_5", resellerId: "res_farhana", walletId: "wal_farhana", amount: 2500, status: "REJECTED", method: "BKASH", requestedAgo: 10, processedAgo: 9 }),
];

// --- Coupons ---------------------------------------------------------------

interface CouponSeed {
  id: string;
  code: string;
  type: Coupon["type"];
  value: number;
  usageLimit: number | null;
  usageCount: number;
  expiresAgo: number | null;
  isActive: boolean;
}

function coupon(seed: CouponSeed): Coupon {
  return {
    id: seed.id,
    code: seed.code,
    type: seed.type,
    value: seed.value,
    minSubtotal: null,
    maxDiscount: null,
    usageLimit: seed.usageLimit,
    usageCount: seed.usageCount,
    perUserLimit: 1,
    startsAt: daysAgo(30),
    expiresAt: seed.expiresAgo === null ? null : daysAgo(seed.expiresAgo),
    isActive: seed.isActive,
    createdAt: daysAgo(30),
    updatedAt: daysAgo(5),
  };
}

export const mockCoupons: Coupon[] = [
  coupon({ id: "cpn_bitoron10", code: "BITORON10", type: "PERCENTAGE", value: 10, usageLimit: 1000, usageCount: 342, expiresAgo: -30, isActive: true }),
  coupon({ id: "cpn_resell15", code: "RESELL15", type: "PERCENTAGE", value: 15, usageLimit: 500, usageCount: 118, expiresAgo: -14, isActive: true }),
  coupon({ id: "cpn_save100", code: "SAVE100", type: "FIXED", value: 100, usageLimit: 200, usageCount: 200, expiresAgo: 2, isActive: false }),
  coupon({ id: "cpn_eid25", code: "EID25", type: "PERCENTAGE", value: 25, usageLimit: null, usageCount: 61, expiresAgo: -5, isActive: true }),
  coupon({ id: "cpn_welcome", code: "WELCOME", type: "FIXED", value: 50, usageLimit: null, usageCount: 890, expiresAgo: null, isActive: true }),
];

// --- Orders ----------------------------------------------------------------

interface OrderSeed {
  id: string;
  number: string;
  userId: string;
  resellerId: string | null;
  status: Order["status"];
  grandTotal: number;
  profit: number;
  placedAgo: number;
}

function order(seed: OrderSeed): Order {
  const shipping = 60;
  const subtotal = seed.grandTotal - shipping;
  return {
    id: seed.id,
    orderNumber: seed.number,
    userId: seed.userId,
    resellerId: seed.resellerId,
    status: seed.status,
    currency: "BDT",
    subtotal,
    discountTotal: 0,
    shippingTotal: shipping,
    taxTotal: 0,
    grandTotal: seed.grandTotal,
    totalProfit: seed.profit,
    couponId: null,
    shippingAddressId: `addr_${seed.userId}`,
    billingAddressId: null,
    placedAt: daysAgo(seed.placedAgo),
    createdAt: daysAgo(seed.placedAgo),
    updatedAt: daysAgo(Math.max(0, seed.placedAgo - 1)),
  };
}

export const mockOrders: Order[] = [
  order({ id: "ord_1", number: "BIT-20260720-1001", userId: "usr_mim", resellerId: "res_tanvir", status: "PENDING", grandTotal: 1510, profit: 550, placedAgo: 0 }),
  order({ id: "ord_2", number: "BIT-20260719-1002", userId: "usr_priya", resellerId: "res_nusrat", status: "CONFIRMED", grandTotal: 1010, profit: 400, placedAgo: 1 }),
  order({ id: "ord_3", number: "BIT-20260719-1003", userId: "usr_imran", resellerId: null, status: "PROCESSING", grandTotal: 950, profit: 260, placedAgo: 1 }),
  order({ id: "ord_4", number: "BIT-20260718-1004", userId: "usr_farhana", resellerId: "res_rafiq", status: "SHIPPED", grandTotal: 1950, profit: 500, placedAgo: 2 }),
  order({ id: "ord_5", number: "BIT-20260717-1005", userId: "usr_hasan", resellerId: "res_tanvir", status: "DELIVERED", grandTotal: 650, profit: 200, placedAgo: 3 }),
  order({ id: "ord_6", number: "BIT-20260716-1006", userId: "usr_sadia", resellerId: "res_nusrat", status: "DELIVERED", grandTotal: 1250, profit: 420, placedAgo: 4 }),
  order({ id: "ord_7", number: "BIT-20260715-1007", userId: "usr_rafiq", resellerId: null, status: "CANCELLED", grandTotal: 480, profit: 0, placedAgo: 5 }),
  order({ id: "ord_8", number: "BIT-20260714-1008", userId: "usr_nusrat", resellerId: "res_rafiq", status: "DELIVERED", grandTotal: 2450, profit: 600, placedAgo: 6 }),
  order({ id: "ord_9", number: "BIT-20260713-1009", userId: "usr_tanvir", resellerId: "res_nusrat", status: "RETURNED", grandTotal: 890, profit: 260, placedAgo: 7 }),
  order({ id: "ord_10", number: "BIT-20260712-1010", userId: "usr_jamal", resellerId: "res_tanvir", status: "DELIVERED", grandTotal: 1650, profit: 450, placedAgo: 8 }),
];

// --- Reviews ---------------------------------------------------------------

interface ReviewSeed {
  id: string;
  productId: string;
  userId: string;
  rating: number;
  body: string;
  status: Review["status"];
  ago: number;
}

function review(seed: ReviewSeed): Review {
  return {
    id: seed.id,
    productId: seed.productId,
    userId: seed.userId,
    orderItemId: null,
    rating: seed.rating,
    title: null,
    body: seed.body,
    status: seed.status,
    createdAt: daysAgo(seed.ago),
    updatedAt: daysAgo(seed.ago),
  };
}

export const mockReviews: Review[] = [
  review({ id: "rev_1", productId: "prod_watch", userId: "usr_tanvir", rating: 5, body: "Great watch, my customers love it!", status: "PUBLISHED", ago: 5 }),
  review({ id: "rev_2", productId: "prod_earbuds", userId: "usr_nusrat", rating: 5, body: "Excellent sound quality.", status: "PUBLISHED", ago: 4 }),
  review({ id: "rev_3", productId: "prod_serum", userId: "usr_sadia", rating: 4, body: "Good for the price.", status: "PUBLISHED", ago: 3 }),
  review({ id: "rev_4", productId: "prod_bag", userId: "usr_farhana", rating: 4, body: "Nice quality bag.", status: "PENDING", ago: 2 }),
  review({ id: "rev_5", productId: "prod_blender", userId: "usr_imran", rating: 5, body: "Very handy and portable.", status: "PENDING", ago: 1 }),
  review({ id: "rev_6", productId: "prod_lipstick", userId: "usr_priya", rating: 2, body: "Colour was different from photos.", status: "PENDING", ago: 1 }),
  review({ id: "rev_7", productId: "prod_cookware", userId: "usr_mim", rating: 5, body: "Best cookware set I've used.", status: "PUBLISHED", ago: 6 }),
  review({ id: "rev_8", productId: "prod_vitc", userId: "usr_hasan", rating: 1, body: "Spam content here.", status: "REJECTED", ago: 7 }),
];

// --- Notifications ---------------------------------------------------------

interface NotificationSeed {
  id: string;
  type: Notification["type"];
  title: string;
  body: string;
  agoHours: number;
  read?: boolean;
}

function notification(seed: NotificationSeed): Notification {
  return {
    id: seed.id,
    userId: "usr_admin",
    type: seed.type,
    title: seed.title,
    body: seed.body,
    data: null,
    readAt: seed.read ? new Date(NOW - seed.agoHours * 3_600_000) : null,
    createdAt: new Date(NOW - seed.agoHours * 3_600_000),
  };
}

export const mockNotifications: Notification[] = [
  notification({ id: "ntf_1", type: "ORDER_UPDATE", title: "New order placed", body: "Order BIT-20260720-1001 needs review.", agoHours: 1 }),
  notification({ id: "ntf_2", type: "SYSTEM", title: "Withdrawal requested", body: "Tanvir's Store requested ৳4,000.", agoHours: 3 }),
  notification({ id: "ntf_3", type: "PAYMENT", title: "Payment received", body: "Order BIT-20260719-1002 was paid.", agoHours: 6 }),
  notification({ id: "ntf_4", type: "COMMISSION", title: "Commission approved", body: "৳3,100 approved for Glow by Nusrat.", agoHours: 10, read: true }),
  notification({ id: "ntf_5", type: "SYSTEM", title: "Low stock alert", body: "3 variants are below reorder level.", agoHours: 20, read: true }),
  notification({ id: "ntf_6", type: "PROMOTION", title: "Coupon expiring", body: "SAVE100 expires in 2 days.", agoHours: 26, read: true }),
];

// --- Low-stock snapshot (view model) ---------------------------------------

export const mockLowStock: LowStockItem[] = [
  { variantId: "var_lipstick", productName: "Matte Lipstick Set (6pc)", sku: "GLW-LIP-6", quantity: 0, reorderLevel: 10 },
  { variantId: "var_bp", productName: "Digital Blood Pressure Monitor", sku: "VIT-BP-01", quantity: 3, reorderLevel: 8 },
  { variantId: "var_bag", productName: "Ladies Hand Bag", sku: "CHC-BAG-01", quantity: 5, reorderLevel: 12 },
  { variantId: "var_serum", productName: "Herbal Glow Face Serum", sku: "GLW-SRM-30", quantity: 7, reorderLevel: 15 },
];
