import {
  mockBrands,
  mockCategories,
  mockCustomers,
  mockInventory,
  mockOrders,
  mockProductVariants,
  mockProducts,
} from "@/lib/admin/mockData";
import { catalogProductById, imagePathsFor } from "@/data/catalog";
import { testimonials as seedTestimonials } from "@/data/home";
import type {
  AdminBrand,
  AdminCategory,
  AdminCoupon,
  AdminImage,
  AdminOrder,
  AdminProduct,
  AdminReseller,
  AdminState,
  AdminUser,
  HomepageSection,
  MediaAsset,
  OrderPaymentStatus,
  OrderSource,
  StoreSettings,
} from "./types";

/**
 * Builds the initial admin state from the shared mock data. Deterministic (no
 * randomness or wall-clock reads) so the server render and the first client
 * render match before localStorage hydration kicks in.
 *
 * This is the "database import" of the mock world; a Prisma implementation
 * would fetch equivalent rows instead.
 */

function productImages(productId: string): AdminImage[] {
  const seed = catalogProductById(productId);
  if (!seed) return [];
  return imagePathsFor(seed).map((url, index) => ({
    id: `${productId}-img-${index}`,
    url,
    name: `Image ${index + 1}`,
  }));
}

function seedProducts(): AdminProduct[] {
  const variantByProduct = new Map(mockProductVariants.map((v) => [v.productId, v]));
  const inventoryByVariant = new Map(mockInventory.map((i) => [i.variantId, i]));

  return mockProducts.map((product) => {
    const variant = variantByProduct.get(product.id);
    const inventory = variant ? inventoryByVariant.get(variant.id) : undefined;
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: variant?.sku ?? "",
      brandId: product.brandId,
      categoryId: product.categoryId,
      status: product.status,
      cost: product.cost,
      price: product.price,
      compareAtPrice: product.compareAtPrice,
      stock: inventory?.quantity ?? 0,
      reorderLevel: inventory?.reorderLevel ?? 0,
      description: product.description ?? "",
      images: productImages(product.id),
      seoTitle: "",
      seoDescription: "",
      ratingAverage: product.ratingAverage,
      ratingCount: product.ratingCount,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  });
}

function seedCategories(): AdminCategory[] {
  return mockCategories.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description ?? "",
    imageUrl: category.imageUrl ?? "",
    parentId: category.parentId,
    position: category.position,
  }));
}

function seedBrands(): AdminBrand[] {
  return mockBrands.map((brand) => ({
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    description: brand.description ?? "",
    logoUrl: brand.logoUrl,
  }));
}

function seedUsers(): AdminUser[] {
  return mockCustomers.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    status: user.status,
    role: "CUSTOMER",
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  }));
}

/** Picks N product ids ordered by a comparator, for the homepage product rails. */
function pickProductIds(
  compare: (a: AdminProduct, b: AdminProduct) => number,
  count: number,
  products: AdminProduct[],
): string[] {
  return [...products].sort(compare).slice(0, count).map((p) => p.id);
}

function seedHomepage(products: AdminProduct[]): HomepageSection[] {
  const bestSellers = pickProductIds((a, b) => b.ratingCount - a.ratingCount, 8, products);
  const trending = pickProductIds(
    (a, b) => b.ratingAverage * b.ratingCount - a.ratingAverage * a.ratingCount,
    8,
    products,
  );
  const newArrivals = pickProductIds(
    (a, b) => b.createdAt.localeCompare(a.createdAt),
    8,
    products,
  );
  const flashSale = products.slice(0, 6).map((p) => p.id);

  const categoryIds = mockCategories.slice(0, 8).map((c) => c.id);
  const brandIds = mockBrands.slice(0, 8).map((b) => b.id);
  const heroImage = mockCategories[0]?.imageUrl ?? "/categories/electronics.svg";

  const sections: Omit<HomepageSection, "position">[] = [
    {
      id: "sec_hero",
      title: "Hero",
      subtitle: "Top-of-page headline banner",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "HERO",
        hero: {
          headline: "Start Reselling with Zero Investment",
          subheadline:
            "Browse thousands of products, share with your audience, and earn profit on every order — we handle sourcing, packing, and delivery.",
          imageUrl: heroImage,
          primaryCta: { label: "Become a Reseller", href: "/become-a-reseller" },
          secondaryCta: { label: "Browse Products", href: "/products" },
        },
      },
    },
    {
      id: "sec_promo_banners",
      title: "Promotional Banners",
      subtitle: "Rotating banner cards under the hero",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "PROMO_BANNERS",
        banners: [
          {
            id: "ban_1",
            title: "Eid Mega Sale",
            subtitle: "Up to 40% profit on festive picks",
            imageUrl: "/categories/fashion-accessories.svg",
            cta: { label: "Shop Now", href: "/products" },
          },
          {
            id: "ban_2",
            title: "New Reseller Bonus",
            subtitle: "Extra commission on your first 10 orders",
            imageUrl: "/categories/beauty-personal-care.svg",
            cta: { label: "Join Free", href: "/become-a-reseller" },
          },
          {
            id: "ban_3",
            title: "Electronics Deals",
            subtitle: "Best-selling gadgets in stock now",
            imageUrl: "/categories/electronics.svg",
            cta: { label: "Explore", href: "/categories/electronics" },
          },
        ],
      },
    },
    {
      id: "sec_flash_sale",
      title: "Flash Sale",
      subtitle: "Time-limited discounted products",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "FLASH_SALE",
        flashSale: { productIds: flashSale, endsAt: null, badgeLabel: "Flash Sale" },
      },
    },
    {
      id: "sec_featured_categories",
      title: "Top Categories",
      subtitle: "Category shortcuts grid",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: { type: "FEATURED_CATEGORIES", categoryIds },
    },
    {
      id: "sec_trending",
      title: "Trending Products",
      subtitle: "Most popular products right now",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: { type: "TRENDING_PRODUCTS", productIds: trending },
    },
    {
      id: "sec_new_arrivals",
      title: "New Arrivals",
      subtitle: "Freshly added to the catalog",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: { type: "NEW_ARRIVALS", productIds: newArrivals },
    },
    {
      id: "sec_best_sellers",
      title: "Best Sellers",
      subtitle: "Highest-selling products",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: { type: "BEST_SELLERS", productIds: bestSellers },
    },
    {
      id: "sec_featured_collections",
      title: "Featured Collections",
      subtitle: "Curated product collections",
      enabled: false,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "FEATURED_COLLECTIONS",
        collections: [
          {
            id: "col_1",
            title: "Work From Home Essentials",
            description: "Everything for a productive home office",
            imageUrl: "/categories/electronics.svg",
            cta: { label: "Shop Collection", href: "/products" },
          },
          {
            id: "col_2",
            title: "Ramadan Ready",
            description: "Festive picks your customers will love",
            imageUrl: "/categories/home-kitchen.svg",
            cta: { label: "Shop Collection", href: "/products" },
          },
        ],
      },
    },
    {
      id: "sec_brand_showcase",
      title: "Brand Showcase",
      subtitle: "Featured brands strip",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: { type: "BRAND_SHOWCASE", brandIds },
    },
    {
      id: "sec_promo_blocks",
      title: "Promotional Blocks",
      subtitle: "Large call-to-action blocks",
      enabled: false,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "PROMOTIONAL_BLOCKS",
        blocks: [
          {
            id: "blk_1",
            title: "Refer & Earn",
            description: "Invite friends and earn bonus commission",
            imageUrl: "/categories/sports-outdoors.svg",
            background: "#F0FDF4",
            cta: { label: "Learn More", href: "/become-a-reseller" },
          },
          {
            id: "blk_2",
            title: "Download the App",
            description: "Manage your store on the go",
            imageUrl: "/categories/books-stationery.svg",
            background: "#EFF6FF",
            cta: { label: "Get the App", href: "/" },
          },
        ],
      },
    },
    {
      id: "sec_testimonials",
      title: "What Resellers Say",
      subtitle: "Customer & reseller testimonials",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "TESTIMONIALS",
        testimonials: seedTestimonials.map((t, index) => ({
          id: `tst_${index + 1}`,
          name: t.name,
          role: t.role,
          quote: t.quote,
          rating: t.rating,
          initials: t.initials,
        })),
      },
    },
    {
      id: "sec_newsletter",
      title: "Newsletter",
      subtitle: "Email signup band",
      enabled: true,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "NEWSLETTER",
        newsletter: {
          heading: "Get the best deals first",
          subheading: "Join our newsletter for weekly product drops and reseller tips.",
          placeholder: "Enter your email",
          buttonLabel: "Subscribe",
        },
      },
    },
    {
      id: "sec_faq",
      title: "Frequently Asked Questions",
      subtitle: "Homepage FAQ accordion",
      enabled: false,
      schedule: { startAt: null, endAt: null },
      content: {
        type: "FAQ",
        faqs: [
          {
            id: "faq_1",
            question: "How do I start reselling on Bitoron?",
            answer:
              "Sign up for free, pick products from the catalog, and share them with your audience at your own markup.",
          },
          {
            id: "faq_2",
            question: "Do I need to buy stock upfront?",
            answer: "No. Bitoron sources, packs, and delivers every order — you never hold inventory.",
          },
          {
            id: "faq_3",
            question: "When do I get paid?",
            answer:
              "Your profit is credited to your wallet after an order is delivered, and you can withdraw anytime.",
          },
        ],
      },
    },
  ];

  return sections.map((section, index) => ({ ...section, position: index }));
}

function seedOrders(): AdminOrder[] {
  const customerById = new Map(mockCustomers.map((customer) => [customer.id, customer]));

  return mockOrders.map((order) => {
    const customer = customerById.get(order.userId);
    const subtotal = order.grandTotal - order.shippingTotal;
    const source: OrderSource = order.resellerId ? "RESELLER" : "WEBSITE";
    const paymentStatus: OrderPaymentStatus = order.status === "DELIVERED" ? "PAID" : "PENDING";

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      source,
      customerId: order.userId,
      customerName: customer?.name ?? "Unknown",
      phone: customer?.phone ?? "",
      address: "",
      items: [
        {
          id: `${order.id}-item`,
          productId: null,
          name: "Order items",
          quantity: 1,
          price: subtotal,
          discount: 0,
        },
      ],
      shippingCharge: order.shippingTotal,
      courier: "",
      paymentMethod: "COD",
      paymentStatus,
      status: order.status,
      notes: "",
      createdAt: order.placedAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    };
  });
}

function seedSettings(): StoreSettings {
  return {
    storeName: "Bitoron.bd",
    tagline: "Zero-investment reselling for Bangladesh",
    supportEmail: "support@bitoron.bd",
    supportPhone: "+880 1700-000000",
    address: "Dhaka, Bangladesh",
    currency: "BDT",
    currencySymbol: "৳",
    logoUrl: "",
    facebookUrl: "https://facebook.com/bitoron",
    instagramUrl: "https://instagram.com/bitoron",
    youtubeUrl: "",
    freeShippingThreshold: 2000,
    codEnabled: true,
    onlinePaymentEnabled: true,
    guestCheckoutEnabled: true,
    maintenanceMode: false,
    delivery: {
      insideDhaka: { charge: 60, eta: "1–2 days" },
      dhakaPeripheral: { charge: 100, eta: "2–3 days" },
      outsideDhaka: { charge: 130, eta: "3–5 days" },
      sameDayAvailable: true,
      sameDayEta: "Today (order before 12 PM)",
    },
  };
}

/** Fixed reference date so seed timestamps are deterministic (no wall-clock). */
const SEED_NOW = new Date("2026-07-20T10:00:00Z").getTime();
const SEED_DAY = 86_400_000;
function seedDaysAgo(n: number): string {
  return new Date(SEED_NOW - n * SEED_DAY).toISOString();
}

interface ResellerSeed {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  status: AdminReseller["status"];
  referralCode: string;
  commissionType: AdminReseller["commissionType"];
  commissionValue: number;
  walletBalance: number;
  totalSales: number;
  totalEarnings: number;
  totalWithdrawn: number;
  createdDaysAgo: number;
}

/** Twelve resellers spanning all statuses, commission types, and value ranges. */
const RESELLER_SEEDS: ResellerSeed[] = [
  { id: "res_001", fullName: "Nusrat Jahan", email: "nusrat@example.com", phone: "01711-223344", status: "ACTIVE", referralCode: "NUSRAT10", commissionType: "PERCENTAGE", commissionValue: 12, walletBalance: 8450, totalSales: 184000, totalEarnings: 22100, totalWithdrawn: 13650, createdDaysAgo: 120 },
  { id: "res_002", fullName: "Rakib Hasan", email: "rakib@example.com", phone: "01812-556677", status: "ACTIVE", referralCode: "RAKIB15", commissionType: "PERCENTAGE", commissionValue: 15, walletBalance: 12300, totalSales: 142000, totalEarnings: 21300, totalWithdrawn: 9000, createdDaysAgo: 95 },
  { id: "res_003", fullName: "Tania Akter", email: "tania@example.com", phone: "01933-889900", status: "PENDING", referralCode: "TANIA20", commissionType: "PERCENTAGE", commissionValue: 10, walletBalance: 0, totalSales: 0, totalEarnings: 0, totalWithdrawn: 0, createdDaysAgo: 4 },
  { id: "res_004", fullName: "Mehedi Arefin", email: "mehedi@example.com", phone: "01677-112233", status: "ACTIVE", referralCode: "MEHEDI-FIXED", commissionType: "FIXED", commissionValue: 80, walletBalance: 4320, totalSales: 96000, totalEarnings: 19200, totalWithdrawn: 14880, createdDaysAgo: 150 },
  { id: "res_005", fullName: "Sumaiya Islam", email: "sumaiya@example.com", phone: "01522-445566", status: "SUSPENDED", referralCode: "SUMAIYA12", commissionType: "PERCENTAGE", commissionValue: 12, walletBalance: 2100, totalSales: 54000, totalEarnings: 6480, totalWithdrawn: 4380, createdDaysAgo: 200 },
  { id: "res_006", fullName: "Arif Chowdhury", email: "arif@example.com", phone: "01789-778899", status: "ACTIVE", referralCode: "ARIF18", commissionType: "PERCENTAGE", commissionValue: 18, walletBalance: 15600, totalSales: 210000, totalEarnings: 37800, totalWithdrawn: 22200, createdDaysAgo: 75 },
  { id: "res_007", fullName: "Farzana Haque", email: "farzana@example.com", phone: "01866-332211", status: "PENDING", referralCode: "FARZANA-FIXED", commissionType: "FIXED", commissionValue: 100, walletBalance: 0, totalSales: 0, totalEarnings: 0, totalWithdrawn: 0, createdDaysAgo: 2 },
  { id: "res_008", fullName: "Sabbir Rahman", email: "sabbir@example.com", phone: "01955-667788", status: "ACTIVE", referralCode: "SABBIR10", commissionType: "PERCENTAGE", commissionValue: 10, walletBalance: 6780, totalSales: 128000, totalEarnings: 12800, totalWithdrawn: 6020, createdDaysAgo: 110 },
  { id: "res_009", fullName: "Lamia Khan", email: "lamia@example.com", phone: "01611-998877", status: "SUSPENDED", referralCode: "LAMIA15", commissionType: "PERCENTAGE", commissionValue: 15, walletBalance: 980, totalSales: 32000, totalEarnings: 4800, totalWithdrawn: 3820, createdDaysAgo: 180 },
  { id: "res_010", fullName: "Tanvir Ahmed", email: "tanvir@example.com", phone: "01744-551122", status: "ACTIVE", referralCode: "TANVIR20", commissionType: "PERCENTAGE", commissionValue: 20, walletBalance: 18900, totalSales: 245000, totalEarnings: 49000, totalWithdrawn: 30100, createdDaysAgo: 60 },
  { id: "res_011", fullName: "Nadia Sultana", email: "nadia@example.com", phone: "01588-224466", status: "PENDING", referralCode: "NADIA-FIXED", commissionType: "FIXED", commissionValue: 60, walletBalance: 0, totalSales: 0, totalEarnings: 0, totalWithdrawn: 0, createdDaysAgo: 7 },
  { id: "res_012", fullName: "Hasan Mahmud", email: "hasan@example.com", phone: "01899-335577", status: "ACTIVE", referralCode: "HASAN12", commissionType: "PERCENTAGE", commissionValue: 12, walletBalance: 7240, totalSales: 162000, totalEarnings: 19440, totalWithdrawn: 12200, createdDaysAgo: 90 },
];

function seedResellers(): AdminReseller[] {
  return RESELLER_SEEDS.map((seed) => {
    const createdAt = seedDaysAgo(seed.createdDaysAgo);
    return {
      id: seed.id,
      fullName: seed.fullName,
      email: seed.email,
      phone: seed.phone,
      status: seed.status,
      referralCode: seed.referralCode,
      commissionType: seed.commissionType,
      commissionValue: seed.commissionValue,
      walletBalance: seed.walletBalance,
      totalSales: seed.totalSales,
      totalEarnings: seed.totalEarnings,
      totalWithdrawn: seed.totalWithdrawn,
      createdAt,
      updatedAt: createdAt,
    };
  });
}

function seedCoupons(): AdminCoupon[] {
  const created = seedDaysAgo(30);
  return [
    {
      id: "cpn_welcome10",
      code: "WELCOME10",
      type: "PERCENTAGE",
      value: 10,
      minPurchase: 0,
      expiresAt: null,
      usageLimit: 0,
      usedCount: 42,
      active: true,
      createdAt: created,
      updatedAt: created,
    },
    {
      id: "cpn_save100",
      code: "SAVE100",
      type: "FIXED",
      value: 100,
      minPurchase: 1000,
      expiresAt: new Date(SEED_NOW + 14 * SEED_DAY).toISOString(),
      usageLimit: 500,
      usedCount: 87,
      active: true,
      createdAt: seedDaysAgo(14),
      updatedAt: seedDaysAgo(2),
    },
    {
      id: "cpn_summer15",
      code: "SUMMER15",
      type: "PERCENTAGE",
      value: 15,
      minPurchase: 1500,
      expiresAt: new Date(SEED_NOW + 7 * SEED_DAY).toISOString(),
      usageLimit: 200,
      usedCount: 200,
      active: false,
      createdAt: seedDaysAgo(45),
      updatedAt: seedDaysAgo(10),
    },
  ];
}

/** Seeds the media library from the generated product/category/banner SVGs. */
function seedMedia(): MediaAsset[] {
  const productImages = mockProducts.slice(0, 12).flatMap((product) =>
    imagePathsFor(catalogProductById(product.id) ?? ({} as never)).slice(0, 1).map((url, i) => ({
      id: `med_prod_${product.id}_${i}`,
      url,
      name: `${product.slug}-${i + 1}.svg`,
      mimeType: "image/svg+xml",
      size: 2400,
      folder: "Products",
      createdAt: seedDaysAgo(20),
    })),
  );
  const categoryImages = mockCategories.map((category, i) => ({
    id: `med_cat_${category.id}`,
    url: `/categories/${category.slug}.svg`,
    name: `${category.slug}.svg`,
    mimeType: "image/svg+xml",
    size: 1800,
    folder: "Categories",
    createdAt: seedDaysAgo(18 - i),
  }));
  return [...productImages, ...categoryImages];
}

export function seedState(): AdminState {
  const products = seedProducts();
  const resellers = seedResellers();
  const created = seedDaysAgo(30);

  return {
    products,
    categories: seedCategories(),
    brands: seedBrands(),
    users: seedUsers(),
    orders: seedOrders(),
    resellers,
    coupons: seedCoupons(),
    media: seedMedia(),
    commissionRules: [
      {
        id: "rule_global_standard",
        name: "Standard Global Commission",
        type: "PERCENTAGE",
        value: 15,
        targetType: "GLOBAL",
        targetId: null,
        active: true,
        createdAt: created,
      },
      {
        id: "rule_electronics_boost",
        name: "Electronics Category Boost",
        type: "PERCENTAGE",
        value: 20,
        targetType: "CATEGORY",
        targetId: "cat_electronics",
        active: true,
        createdAt: seedDaysAgo(15),
      },
    ],
    walletTransactions: [
      {
        id: "tx_seed_1",
        resellerId: resellers[0]?.id ?? "res_nusrat",
        type: "COMMISSION_EARNED",
        amount: 2450,
        balanceAfter: 12450,
        description: "Commission released for delivered order #ORD-1002",
        referenceId: "ord_2",
        createdAt: seedDaysAgo(5),
      },
      {
        id: "tx_seed_2",
        resellerId: resellers[0]?.id ?? "res_nusrat",
        type: "WITHDRAWAL_PAYOUT",
        amount: 5000,
        balanceAfter: 7450,
        description: "Withdrawal payout completed via bKash",
        referenceId: "wd_seed_1",
        createdAt: seedDaysAgo(2),
      },
    ],
    withdrawals: [
      {
        id: "wd_seed_1",
        resellerId: resellers[0]?.id ?? "res_nusrat",
        resellerName: resellers[0]?.fullName ?? "Nusrat Jahan",
        amount: 5000,
        paymentMethod: "BKASH",
        accountDetails: "01711223344",
        status: "PAID",
        notes: "Paid via bKash merchant payout",
        createdAt: seedDaysAgo(4),
        updatedAt: seedDaysAgo(2),
      },
      {
        id: "wd_seed_2",
        resellerId: resellers[1]?.id ?? "res_tanvir",
        resellerName: resellers[1]?.fullName ?? "Tanvir Ahmed",
        amount: 2500,
        paymentMethod: "NAGAD",
        accountDetails: "01899887766",
        status: "PENDING",
        notes: "Pending admin review",
        createdAt: seedDaysAgo(1),
        updatedAt: seedDaysAgo(1),
      },
    ],
    homepage: { sections: seedHomepage(products) },
    settings: seedSettings(),
  };
}
