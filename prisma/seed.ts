import { PrismaClient, UserStatus, ProductStatus, CouponType, ResellerStatus } from "@prisma/client";
import { auth } from "../src/lib/auth/betterAuth";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting Bitoron.bd production seed script...");

  // 1. Seed Roles
  console.log("1. Seeding system roles...");
  const superAdminRole = await prisma.role.upsert({
    where: { name: "SUPER_ADMIN" },
    update: {},
    create: { name: "SUPER_ADMIN", description: "Super Administrator with full system control" },
  });

  const adminRole = await prisma.role.upsert({
    where: { name: "ADMIN" },
    update: {},
    create: { name: "ADMIN", description: "Administrator for product, order, and reseller operations" },
  });

  const resellerRole = await prisma.role.upsert({
    where: { name: "RESELLER" },
    update: {},
    create: { name: "RESELLER", description: "Authenticated Reseller with profit margin access" },
  });

  const customerRole = await prisma.role.upsert({
    where: { name: "CUSTOMER" },
    update: {},
    create: { name: "CUSTOMER", description: "Retail Customer" },
  });

  // 2. Seed Users via Better Auth
  console.log("2. Seeding default accounts via Better Auth...");

  async function seedUser(email: string, pass: string, name: string, phone: string, roleRecord: typeof adminRole) {
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      try {
        await auth.api.signUpEmail({
          body: { email, password: pass, name },
        });
        user = await prisma.user.findUnique({ where: { email } });
      } catch (e) {
        console.warn(`Note on seeding ${email}:`, e);
        user = await prisma.user.upsert({
          where: { email },
          update: { phone, status: UserStatus.ACTIVE },
          create: { email, phone, name, status: UserStatus.ACTIVE },
        });
      }
    }
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { phone, status: UserStatus.ACTIVE },
      });
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: roleRecord.id } },
        update: {},
        create: { userId: user.id, roleId: roleRecord.id },
      });
    }
    return user!;
  }

  await seedUser("superadmin@bitoron.bd", "SuperAdmin123!", "Super Admin", "01700000001", superAdminRole);
  await seedUser("admin@bitoron.bd", "Admin123!", "Admin User", "01700000002", adminRole);
  const resellerUser = await seedUser("reseller@bitoron.bd", "Reseller123!", "Demo Reseller", "01700000003", resellerRole);
  const customerUser = await seedUser("customer@bitoron.bd", "Customer123!", "Demo Customer", "01700000004", customerRole);

  // 3. Seed Reseller Profile & Wallet
  console.log("3. Seeding reseller profile & wallet...");
  const reseller = await prisma.reseller.upsert({
    where: { userId: resellerUser.id },
    update: {},
    create: {
      userId: resellerUser.id,
      storeName: "Bitoron Express Store",
      storeSlug: "bitoron-express",
      status: ResellerStatus.ACTIVE,
      commissionRate: 15.0,
      approvedAt: new Date(),
    },
  });

  await prisma.wallet.upsert({
    where: { resellerId: reseller.id },
    update: {},
    create: {
      resellerId: reseller.id,
      balance: 2500.0,
      pendingBalance: 1200.0,
      currency: "BDT",
    },
  });

  // 4. Seed Categories
  console.log("4. Seeding product categories...");
  const foodsCat = await prisma.category.upsert({
    where: { slug: "foods" },
    update: {},
    create: { name: "Foods & Organic", slug: "foods", description: "Organic foods, honey, and snacks" },
  });

  const honeyCat = await prisma.category.upsert({
    where: { slug: "honey" },
    update: {},
    create: { name: "Raw Honey", slug: "honey", parentId: foodsCat.id, description: "Pure Sundarban honey" },
  });

  const electronicsCat = await prisma.category.upsert({
    where: { slug: "electronics" },
    update: {},
    create: { name: "Electronics & Gadgets", slug: "electronics", description: "Smartwatches, earbuds, and accessories" },
  });

  await prisma.category.upsert({
    where: { slug: "beauty-personal-care" },
    update: {},
    create: { name: "Beauty & Care", slug: "beauty-personal-care", description: "Skincare and grooming" },
  });

  // 5. Seed Brands
  console.log("5. Seeding brands...");
  const bitoronBrand = await prisma.brand.upsert({
    where: { slug: "bitoron" },
    update: {},
    create: { name: "Bitoron Essentials", slug: "bitoron", description: "Premium house brand" },
  });

  const tropicaBrand = await prisma.brand.upsert({
    where: { slug: "tropica" },
    update: {},
    create: { name: "Tropica Organic", slug: "tropica", description: "Natural & organic food items" },
  });

  // 6. Seed Sample Products
  console.log("6. Seeding products...");
  const p1 = await prisma.product.upsert({
    where: { slug: "t900-ultra-smart-watch" },
    update: {},
    create: {
      name: "T900 Ultra Smart Watch 2.09 Inch HD Display",
      slug: "t900-ultra-smart-watch",
      description: "Bluetooth calling, health tracker, wireless charging.",
      brandId: bitoronBrand.id,
      categoryId: electronicsCat.id,
      status: ProductStatus.ACTIVE,
      price: 1250.0,
      compareAtPrice: 1850.0,
      cost: 900.0,
    },
  });

  const p2 = await prisma.product.upsert({
    where: { slug: "pro-wireless-earbuds" },
    update: {},
    create: {
      name: "Pro ANC Wireless Earbuds Bluetooth 5.3",
      slug: "pro-wireless-earbuds",
      description: "Active noise cancellation, deep bass, 30hr battery.",
      brandId: bitoronBrand.id,
      categoryId: electronicsCat.id,
      status: ProductStatus.ACTIVE,
      price: 1450.0,
      compareAtPrice: 2200.0,
      cost: 1050.0,
    },
  });

  await prisma.product.upsert({
    where: { slug: "sundarban-raw-mustard-honey-500g" },
    update: {},
    create: {
      name: "Sundarban Raw Organic Mustard Honey 500g",
      slug: "sundarban-raw-mustard-honey-500g",
      description: "100% natural, unfiltered mustard flower honey.",
      brandId: tropicaBrand.id,
      categoryId: honeyCat.id,
      status: ProductStatus.ACTIVE,
      price: 480.0,
      compareAtPrice: 600.0,
      cost: 340.0,
    },
  });

  // 7. Seed Coupons
  console.log("7. Seeding discount coupons...");
  const welcomeCoupon = await prisma.coupon.upsert({
    where: { code: "WELCOME100" },
    update: {},
    create: {
      code: "WELCOME100",
      type: CouponType.FIXED,
      value: 100.0,
      minSubtotal: 500.0,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: "SUMMER10" },
    update: {},
    create: {
      code: "SUMMER10",
      type: CouponType.PERCENTAGE,
      value: 10.0,
      minSubtotal: 1000.0,
      maxDiscount: 300.0,
      isActive: true,
    },
  });

  // 8. Seed Realistic Business Data (Orders, Commissions, Wallet Ledger, Withdrawals)
  console.log("8. Seeding sample orders, financial transactions, and ledger entries...");

  // Sample Shipping Address
  const address = await prisma.address.create({
    data: {
      userId: customerUser.id,
      type: "SHIPPING" as const,
      fullName: "Demo Customer",
      phone: "01700000004",
      line1: "House 42, Road 11, Banani",
      city: "Dhaka North",
      district: "Dhaka",
      postcode: "1213",
      country: "BD",
      isDefault: true,
    },
  });

  // Delivered Order (Generate Commission & Wallet Credit)
  const deliveredOrder = await prisma.order.create({
    data: {
      orderNumber: "BIT-20260720-0001",
      userId: customerUser.id,
      resellerId: reseller.id,
      status: "DELIVERED" as const,
      currency: "BDT",
      subtotal: 1250.0,
      shippingTotal: 60.0,
      discountTotal: 100.0,
      taxTotal: 0.0,
      grandTotal: 1210.0,
      totalProfit: 350.0,
      couponId: welcomeCoupon.id,
      shippingAddressId: address.id,
      placedAt: new Date("2026-07-20T10:00:00Z"),
      items: {
        create: [
          {
            productId: p1.id,
            productName: "T900 Ultra Smart Watch 2.09 Inch HD Display",
            sku: "WT-T900U",
            unitPrice: 1250.0,
            unitCost: 900.0,
            quantity: 1,
            lineTotal: 1250.0,
            resellerProfit: 350.0,
          },
        ],
      },
      payments: {
        create: [
          {
            method: "COD" as const,
            status: "PAID" as const,
            amount: 1210.0,
            currency: "BDT",
            paidAt: new Date("2026-07-22T14:00:00Z"),
          },
        ],
      },
    },
  });

  // Pending Order
  await prisma.order.create({
    data: {
      orderNumber: "BIT-20260725-0002",
      userId: customerUser.id,
      resellerId: reseller.id,
      status: "PENDING" as const,
      currency: "BDT",
      subtotal: 1450.0,
      shippingTotal: 60.0,
      discountTotal: 0.0,
      taxTotal: 0.0,
      grandTotal: 1510.0,
      totalProfit: 400.0,
      shippingAddressId: address.id,
      placedAt: new Date("2026-07-25T11:30:00Z"),
      items: {
        create: [
          {
            productId: p2.id,
            productName: "Pro ANC Wireless Earbuds Bluetooth 5.3",
            sku: "EB-PRO-ANC",
            unitPrice: 1450.0,
            unitCost: 1050.0,
            quantity: 1,
            lineTotal: 1450.0,
            resellerProfit: 400.0,
          },
        ],
      },
    },
  });

  // Commission Record
  await prisma.commission.create({
    data: {
      resellerId: reseller.id,
      orderId: deliveredOrder.id,
      amount: 350.0,
      rate: 15.0,
      status: "APPROVED" as const,
      approvedAt: new Date("2026-07-22T14:05:00Z"),
      paidAt: new Date("2026-07-22T14:05:00Z"),
    },
  });

  // Wallet Transaction Ledger Entries (Credit Commission & Debit Approved Cashout)
  const wallet = await prisma.wallet.findUniqueOrThrow({ where: { resellerId: reseller.id } });

  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: "CREDIT" as const,
      reason: "COMMISSION" as const,
      amount: 350.0,
      balanceAfter: 2850.0,
      referenceId: deliveredOrder.id,
      description: "Commission earned for Order BIT-20260720-0001",
    },
  });

  // Completed Withdrawal & Ledger Debit
  const approvedWithdrawal = await prisma.withdrawal.create({
    data: {
      resellerId: reseller.id,
      walletId: wallet.id,
      amount: 350.0,
      status: "COMPLETED" as const,
      method: "BKASH" as const,
      destination: { phone: "01700000003" },
      requestedAt: new Date("2026-07-24T09:00:00Z"),
      processedAt: new Date("2026-07-24T16:00:00Z"),
      note: "Weekly payout via bKash Merchant API",
    },
  });

  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: "DEBIT" as const,
      reason: "WITHDRAWAL" as const,
      amount: 350.0,
      balanceAfter: 2500.0,
      referenceId: approvedWithdrawal.id,
      description: "Payout withdrawal SF-BKASH-350",
    },
  });

  // Pending Withdrawal Request
  await prisma.withdrawal.create({
    data: {
      resellerId: reseller.id,
      walletId: wallet.id,
      amount: 500.0,
      status: "REQUESTED" as const,
      method: "BKASH" as const,
      destination: { phone: "01700000003" },
      requestedAt: new Date("2026-07-26T09:00:00Z"),
      note: "Cashout request pending admin approval",
    },
  });

  console.log("✅ Comprehensive seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
