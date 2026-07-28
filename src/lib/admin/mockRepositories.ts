import type { Wallet, WalletTransaction } from "@/lib/database";
import type {
  BrandRepository,
  CategoryRepository,
  CouponRepository,
  InventoryRepository,
  NotificationRepository,
  OrderRepository,
  PaginatedResult,
  Pagination,
  ProductRepository,
  ProductVariantRepository,
  ResellerRepository,
  ReviewRepository,
  UserRepository,
  WalletRepository,
  WithdrawalRepository,
} from "@/lib/repositories";
import {
  mockBrands,
  mockCategories,
  mockCoupons,
  mockCustomers,
  mockInventory,
  mockNotifications,
  mockOrders,
  mockProducts,
  mockProductVariants,
  mockResellers,
  mockReviews,
  mockWallets,
  mockWithdrawals,
} from "./mockData";

/**
 * In-memory implementations of the repository interfaces from
 * `@/lib/repositories`, backed by the admin mock data. Admin pages depend only
 * on the interfaces, so replacing this module with a Prisma-backed
 * implementation later requires no changes to the pages. Read-only: mutating
 * methods reject, matching the "no CRUD yet" scope.
 */

const READ_ONLY = "Mock repositories are read-only";

function paginate<T>(items: T[], pagination?: Pagination): PaginatedResult<T> {
  const page = Math.max(1, pagination?.page ?? 1);
  const pageSize = Math.max(1, pagination?.pageSize ?? 20);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total: items.length, page, pageSize };
}

interface HasId {
  id: string;
}

function base<T extends HasId>(items: T[]) {
  return {
    async findById(id: string): Promise<T | null> {
      return items.find((item) => item.id === id) ?? null;
    },
    async findMany(params?: { pagination?: Pagination }): Promise<PaginatedResult<T>> {
      return paginate(items, params?.pagination);
    },
    async create(): Promise<T> {
      throw new Error(READ_ONLY);
    },
    async update(): Promise<T> {
      throw new Error(READ_ONLY);
    },
    async delete(): Promise<void> {
      throw new Error(READ_ONLY);
    },
  };
}

const walletTransactions: WalletTransaction[] = [];

function createUserRepository(): UserRepository {
  return {
    ...base(mockCustomers),
    async findByEmail(email) {
      return mockCustomers.find((user) => user.email === email) ?? null;
    },
    async findByPhone(phone) {
      return mockCustomers.find((user) => user.phone === phone) ?? null;
    },
    async listPermissionKeys() {
      return [];
    },
    async assignRole() {
      throw new Error(READ_ONLY);
    },
    async removeRole() {
      throw new Error(READ_ONLY);
    },
  };
}

function createBrandRepository(): BrandRepository {
  return {
    ...base(mockBrands),
    async findBySlug(slug) {
      return mockBrands.find((brand) => brand.slug === slug) ?? null;
    },
  };
}

function createCategoryRepository(): CategoryRepository {
  return {
    ...base(mockCategories),
    async findBySlug(slug) {
      return mockCategories.find((category) => category.slug === slug) ?? null;
    },
    async listChildren(parentId) {
      return mockCategories.filter((category) => category.parentId === parentId);
    },
  };
}

function createProductRepository(): ProductRepository {
  return {
    ...base(mockProducts),
    async findBySlug(slug) {
      return mockProducts.find((product) => product.slug === slug) ?? null;
    },
    async query(params) {
      let items = mockProducts;
      if (params.categoryId) items = items.filter((p) => p.categoryId === params.categoryId);
      if (params.brandId) items = items.filter((p) => p.brandId === params.brandId);
      if (params.status) items = items.filter((p) => p.status === params.status);
      if (params.search) {
        const query = params.search.toLowerCase();
        items = items.filter((p) => p.name.toLowerCase().includes(query));
      }
      return paginate(items, params.pagination);
    },
    async refreshRating() {
      // No-op: ratings are precomputed in the mock data.
    },
  };
}

function createProductVariantRepository(): ProductVariantRepository {
  return {
    ...base(mockProductVariants),
    async findBySku(sku) {
      return mockProductVariants.find((variant) => variant.sku === sku) ?? null;
    },
    async listByProduct(productId) {
      return mockProductVariants.filter((variant) => variant.productId === productId);
    },
  };
}

function createInventoryRepository(): InventoryRepository {
  return {
    ...base(mockInventory),
    async findByVariant(variantId) {
      return mockInventory.find((inventory) => inventory.variantId === variantId) ?? null;
    },
    async adjustQuantity() {
      throw new Error(READ_ONLY);
    },
    async adjustReserved() {
      throw new Error(READ_ONLY);
    },
  };
}

function createOrderRepository(): OrderRepository {
  const byNewest = [...mockOrders].sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime());
  return {
    ...base(mockOrders),
    async findByOrderNumber(orderNumber) {
      return mockOrders.find((order) => order.orderNumber === orderNumber) ?? null;
    },
    async query(params) {
      let items = byNewest;
      if (params.userId) items = items.filter((o) => o.userId === params.userId);
      if (params.resellerId) items = items.filter((o) => o.resellerId === params.resellerId);
      if (params.status) items = items.filter((o) => o.status === params.status);
      return paginate(items, params.pagination);
    },
    async listItems() {
      return [];
    },
    async updateStatus() {
      throw new Error(READ_ONLY);
    },
  };
}

function createResellerRepository(): ResellerRepository {
  return {
    ...base(mockResellers),
    async findByUser(userId) {
      return mockResellers.find((reseller) => reseller.userId === userId) ?? null;
    },
    async findByStoreSlug(storeSlug) {
      return mockResellers.find((reseller) => reseller.storeSlug === storeSlug) ?? null;
    },
  };
}

function createWalletRepository(): WalletRepository {
  return {
    ...base(mockWallets),
    async findByUser(userId) {
      return mockWallets.find((wallet) => wallet.userId === userId) ?? null;
    },
    async findByReseller(resellerId) {
      return mockWallets.find((wallet) => wallet.resellerId === resellerId) ?? null;
    },
    async getOrCreateWallet(userId) {
      const existing = mockWallets.find((wallet) => wallet.userId === userId);
      if (existing) return existing;
      const newW: Wallet = {
        id: `wlt_${Date.now()}`,
        userId,
        resellerId: null,
        totalBalance: 0,
        heldBalance: 0,
        availableBalance: 0,
        outstandingDue: 0,
        balance: 0,
        pendingBalance: 0,
        currency: "BDT",
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockWallets.push(newW);
      return newW;
    },
    async listTransactions(walletId, pagination) {
      const items = walletTransactions.filter((tx) => tx.walletId === walletId);
      return paginate(items, pagination);
    },
    async recordTransaction() {
      throw new Error(READ_ONLY);
    },
    async depositWithTransaction() {
      throw new Error(READ_ONLY);
    },
    async holdWithTransaction() {
      throw new Error(READ_ONLY);
    },
    async settleWithTransaction() {
      throw new Error(READ_ONLY);
    },
    async payoutWithTransaction() {
      throw new Error(READ_ONLY);
    },
    async clearOutstandingDueWithTransaction() {
      throw new Error(READ_ONLY);
    },
  };
}

function createWithdrawalRepository(): WithdrawalRepository {
  const byNewest = [...mockWithdrawals].sort(
    (a, b) => b.requestedAt.getTime() - a.requestedAt.getTime(),
  );
  return {
    ...base(mockWithdrawals),
    async query(params) {
      let items = byNewest;
      if (params.resellerId) items = items.filter((w) => w.resellerId === params.resellerId);
      if (params.status) items = items.filter((w) => w.status === params.status);
      return paginate(items, params.pagination);
    },
    async updateStatus() {
      throw new Error(READ_ONLY);
    },
  };
}

function createCouponRepository(): CouponRepository {
  return {
    ...base(mockCoupons),
    async findByCode(code) {
      return mockCoupons.find((coupon) => coupon.code === code.toUpperCase()) ?? null;
    },
    async incrementUsage() {
      throw new Error(READ_ONLY);
    },
  };
}

function createReviewRepository(): ReviewRepository {
  const byNewest = [...mockReviews].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return {
    ...base(mockReviews),
    async query(params) {
      let items = byNewest;
      if (params.productId) items = items.filter((r) => r.productId === params.productId);
      if (params.userId) items = items.filter((r) => r.userId === params.userId);
      if (params.status) items = items.filter((r) => r.status === params.status);
      return paginate(items, params.pagination);
    },
    async updateStatus() {
      throw new Error(READ_ONLY);
    },
  };
}

function createNotificationRepository(): NotificationRepository {
  return {
    ...base(mockNotifications),
    async listByUser(userId, pagination) {
      const items = mockNotifications.filter((n) => n.userId === userId);
      return paginate(items, pagination);
    },
    async countUnread(userId) {
      return mockNotifications.filter((n) => n.userId === userId && n.readAt === null).length;
    },
    async markRead() {
      throw new Error(READ_ONLY);
    },
    async markAllRead() {
      throw new Error(READ_ONLY);
    },
  };
}

export interface AdminRepositories {
  users: UserRepository;
  products: ProductRepository;
  productVariants: ProductVariantRepository;
  inventory: InventoryRepository;
  categories: CategoryRepository;
  brands: BrandRepository;
  orders: OrderRepository;
  resellers: ResellerRepository;
  wallets: WalletRepository;
  withdrawals: WithdrawalRepository;
  coupons: CouponRepository;
  reviews: ReviewRepository;
  notifications: NotificationRepository;
}

let singleton: AdminRepositories | null = null;

/**
 * Accessor for the admin repository set. Swap the body for a Prisma-backed
 * container later; call sites (server components) stay identical.
 */
export function getAdminRepositories(): AdminRepositories {
  if (!singleton) {
    singleton = {
      users: createUserRepository(),
      products: createProductRepository(),
      productVariants: createProductVariantRepository(),
      inventory: createInventoryRepository(),
      categories: createCategoryRepository(),
      brands: createBrandRepository(),
      orders: createOrderRepository(),
      resellers: createResellerRepository(),
      wallets: createWalletRepository(),
      withdrawals: createWithdrawalRepository(),
      coupons: createCouponRepository(),
      reviews: createReviewRepository(),
      notifications: createNotificationRepository(),
    };
  }
  return singleton;
}
