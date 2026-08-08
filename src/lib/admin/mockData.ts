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
import {
  catalogBrands,
  catalogCategories,
  catalogProducts,
  type CatalogProductSeed,
} from "@/data/catalog";
import { catalogReviews } from "@/data/catalog/reviews";
import { catalogReviewers } from "@/data/catalog/reviewers";

/**
 * Seed data for the admin dashboard. Domain-shaped (typed with the models in
 * `src/lib/database`) so it can be served through the repository interfaces
 * exactly as a Prisma-backed implementation would. Read-only.
 *
 * The catalog itself (brands, categories, products, variants, inventory,
 * customers, reviews) is projected from the shared demo seed in
 * `src/data/catalog/`, which the storefront also consumes — so the admin panel
 * and the shop can never disagree about what is in the catalog.
 */

const NOW = new Date("2026-07-31T10:00:00Z").getTime();
const DAY = 86_400_000;
function daysAgo(n: number): Date {
  return new Date(NOW - n * DAY);
}

// --- Brands ----------------------------------------------------------------

export const mockBrands: Brand[] = catalogBrands.map((seed) => ({
  id: seed.id,
  name: seed.name,
  slug: seed.slug,
  logoUrl: null,
  description: seed.description,
  createdAt: daysAgo(140),
  updatedAt: daysAgo(30),
}));

// --- Categories ------------------------------------------------------------

export const mockCategories: Category[] = catalogCategories.map((seed) => ({
  id: seed.id,
  name: seed.name,
  slug: seed.slug,
  parentId: null,
  description: seed.description,
  imageUrl: `/categories/${seed.slug}.svg`,
  position: seed.position,
  createdAt: daysAgo(140),
  updatedAt: daysAgo(45),
}));

// --- Products --------------------------------------------------------------

function toDomainProduct(seed: CatalogProductSeed, index: number): Product {
  return {
    id: seed.id,
    name: seed.name,
    slug: seed.id,
    description: seed.pitch,
    brandId: seed.brandId,
    categoryId: seed.categoryId,
    status: seed.status ?? "ACTIVE",
    price: seed.price,
    minSellingPrice: Math.round(seed.cost * 1.1),
    basePrice: seed.cost,
    compareAtPrice: seed.originalPrice,
    cost: seed.cost,
    ratingAverage: seed.rating,
    ratingCount: seed.reviewCount,
    // Staggered so the catalog has a believable spread of publish dates.
    publishedAt: daysAgo(30 + (index % 90)),
    createdAt: daysAgo(30 + (index % 90)),
    updatedAt: daysAgo(index % 14),
  };
}

export const mockProducts: Product[] = catalogProducts.map(toDomainProduct);

// --- Product variants & inventory -------------------------------------------
//
// Per docs/database/decisions.md #8 every product has exactly one default
// variant (no configurable options yet), which is where SKU and stock live.

export const mockProductVariants: ProductVariant[] = catalogProducts.map((seed, index) => ({
  id: `var_${seed.id}`,
  productId: seed.id,
  sku: seed.sku,
  name: "Default",
  attributes: {},
  price: null,
  compareAtPrice: null,
  cost: null,
  position: 0,
  createdAt: daysAgo(30 + (index % 90)),
  updatedAt: daysAgo(index % 14),
}));

export const mockInventory: Inventory[] = catalogProducts.map((seed, index) => ({
  id: `inv_${seed.id}`,
  variantId: `var_${seed.id}`,
  quantity: seed.stock,
  reserved: 0,
  reorderLevel: seed.reorderLevel,
  warehouseCode: null,
  createdAt: daysAgo(30 + (index % 90)),
  updatedAt: daysAgo(index % 7),
}));

// --- Customers (users) -----------------------------------------------------

export const mockCustomers: User[] = catalogReviewers.map((seed) => ({
  id: seed.id,
  email: seed.email,
  emailVerifiedAt: seed.verified === false ? null : daysAgo(seed.createdAgo),
  phone: seed.phone,
  name: seed.name,
  passwordHash: null,
  avatarUrl: null,
  status: seed.status ?? "ACTIVE",
  role: "CUSTOMER",
  createdAt: daysAgo(seed.createdAgo),
  updatedAt: daysAgo(2),
}));


// --- Resellers -------------------------------------------------------------

interface ResellerSeed {
  id: string;
  userId: string;
  storeName: string;
  storeSlug: string;
  status: Reseller["status"];
  referralNum?: string;
  approvedAgo: number | null;
}

function reseller(seed: ResellerSeed): Reseller {
  return {
    id: seed.id,
    userId: seed.userId,
    storeName: seed.storeName,
    storeSlug: seed.storeSlug,
    status: seed.status,
    referralNumber: seed.referralNum ?? (seed.status === "ACTIVE" ? `BTR-${seed.id.replace("res_", "")}` : null),
    dateOfBirth: new Date("1995-05-15"),
    gender: "Other",
    district: "Dhaka",
    address: "Dhaka, Bangladesh",
    whatsappNumber: "01700000000",
    facebookProfile: "https://facebook.com/profile",
    approvedAt: seed.approvedAgo === null ? null : daysAgo(seed.approvedAgo),
    createdAt: daysAgo(seed.approvedAgo ?? 5),
    updatedAt: daysAgo(3),
  };
}

export const mockResellers: Reseller[] = [
  reseller({ id: "res_tanvir", userId: "usr_tanvir", storeName: "Tanvir's Store", storeSlug: "tanvirs-store", status: "ACTIVE", referralNum: "BTR-100001", approvedAgo: 55 }),
  reseller({ id: "res_nusrat", userId: "usr_nusrat", storeName: "Glow by Nusrat", storeSlug: "glow-by-nusrat", status: "ACTIVE", referralNum: "BTR-100002", approvedAgo: 48 }),
  reseller({ id: "res_rafiq", userId: "usr_rafiq", storeName: "Rafiq Mart", storeSlug: "rafiq-mart", status: "ACTIVE", referralNum: "BTR-100003", approvedAgo: 35 }),
  reseller({ id: "res_farhana", userId: "usr_farhana", storeName: "Farhana Boutique", storeSlug: "farhana-boutique", status: "SUSPENDED", referralNum: "BTR-100004", approvedAgo: 16 }),
  reseller({ id: "res_imran", userId: "usr_imran", storeName: "Imran Deals", storeSlug: "imran-deals", status: "PENDING", approvedAgo: null }),
  reseller({ id: "res_priya", userId: "usr_priya", storeName: "Priya Picks", storeSlug: "priya-picks", status: "PENDING", approvedAgo: null }),
];

// --- Wallets ---------------------------------------------------------------

function wallet(id: string, resellerId: string, balance: number, pending: number, outstanding = 0): Wallet {
  return {
    id,
    userId: `usr_${resellerId.replace("res_", "")}`,
    resellerId,
    totalBalance: balance + pending,
    heldBalance: pending,
    availableBalance: balance,
    outstandingDue: outstanding,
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
    couponId: null,
    shippingAddressId: `addr_${seed.userId}`,
    billingAddressId: null,
    placedAt: daysAgo(seed.placedAgo),
    securityDeposit: 200,
    deliveryCost: 60,
    depositRefund: 140,
    resellerProfit: seed.profit,
    handedToCourierAt: seed.status === "SHIPPED" || seed.status === "DELIVERED" ? daysAgo(seed.placedAgo) : null,
    courierReturnFee: 0,
    financialStatus: seed.status === "DELIVERED" ? "SETTLED" : "HELD",
    settledAt: seed.status === "DELIVERED" ? daysAgo(seed.placedAgo) : null,
    settledBy: seed.status === "DELIVERED" ? "admin" : null,
    createdAt: daysAgo(seed.placedAgo),
    updatedAt: daysAgo(Math.max(0, seed.placedAgo - 1)),
  };
}

export const mockOrders: Order[] = [
  order({ id: "ord_1", number: "BIT-20260720-1001", userId: "usr_mim", resellerId: "res_tanvir", status: "PENDING", grandTotal: 1510, profit: 550, placedAgo: 0 }),
  order({ id: "ord_2", number: "BIT-20260719-1002", userId: "usr_priya", resellerId: "res_nusrat", status: "HOLD_APPLIED", grandTotal: 1010, profit: 400, placedAgo: 1 }),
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

export const mockReviews: Review[] = catalogReviews.map((seed) => ({
  id: seed.id,
  productId: seed.productId,
  userId: seed.userId,
  orderItemId: seed.verifiedPurchase ? `oitem_${seed.id}` : null,
  rating: seed.rating,
  title: seed.title,
  body: seed.body,
  status: seed.status,
  createdAt: daysAgo(seed.daysAgo),
  updatedAt: daysAgo(seed.daysAgo),
}));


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
