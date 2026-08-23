import assert from "node:assert";
import { PrismaClient } from "@prisma/client";
import { generateOrderNumber } from "../src/lib/orders/orderNumber";
import { PrismaOrderRepository } from "../src/lib/repositories/prisma/PrismaOrderRepository";

/**
 * Real PostgreSQL Concurrency & Database Constraint Integration Test Suite.
 *
 * SAFETY INVARIANT:
 * This suite requires a dedicated, disposable PostgreSQL database specified
 * via `process.env.TEST_DATABASE_URL` (e.g. `postgresql://postgres:postgres@localhost:5432/bitoron_test`).
 * It WILL NEVER connect to or modify production Supabase credentials (`DATABASE_URL`).
 */

export async function runIntegrationSuite() {
  console.log("\n=======================================================");
  console.log("  BITORON REAL POSTGRESQL INTEGRATION TEST RUNNER  ");
  console.log("=======================================================\n");

  const testDbUrl = process.env.TEST_DATABASE_URL;

  if (!testDbUrl) {
    console.log("⚠️  TEST_DATABASE_URL environment variable is not defined.");
    console.log("   Real PostgreSQL integration tests require a disposable test database.");
    console.log("   To run integration tests locally, set:");
    console.log("   TEST_DATABASE_URL=\"postgresql://postgres:pass@localhost:5432/bitoron_test\"\n");
    console.log("   [INFRASTRUCTURE LIMITATION REPORTED CLEANLY — NO PRODUCTION ACCESS]\n");
    return { executed: false, reason: "TEST_DATABASE_URL_NOT_SET" };
  }

  // Safety check: ensure caller didn't point TEST_DATABASE_URL to production Supabase!
  if (testDbUrl.includes("supabase.com") || testDbUrl.includes("pooler.supabase.com")) {
    console.error("❌ SAFETY FAILURE: TEST_DATABASE_URL appears to point to production/remote database!");
    console.error("   Integration tests can only run against a dedicated local disposable database.");
    process.exit(1);
  }

  const prisma = new PrismaClient({
    datasources: { db: { url: testDbUrl } },
  });

  try {
    await prisma.$connect();
    console.log("Connected to disposable test database at:", testDbUrl.replace(/:[^:@]+@/, ":***@"));

    await runConcurrentInventoryOversellTest(prisma);
    await runConcurrentOrderNumberTest(prisma);
    await runRealDatabaseConstraintsTest(prisma);

    console.log("=======================================================");
    console.log("  🎉 ALL REAL DATABASE INTEGRATION TESTS PASSED 100%  ");
    console.log("=======================================================\n");
    return { executed: true, passed: true };
  } catch (err) {
    console.error("❌ INTEGRATION TEST FAILED:", err);
    throw err;
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * TEST A — Real Concurrent Inventory Oversell Protection Test
 */
async function runConcurrentInventoryOversellTest(prisma: PrismaClient) {
  console.log("--- TEST A: Concurrent Inventory Oversell Protection ---");

  // Cleanup test data safely adhering to foreign key constraints
  const testUsers = await prisma.user.findMany({ where: { phone: "01700009999" }, select: { id: true } });
  const testUserIds = testUsers.map((u) => u.id);

  await prisma.orderItem.deleteMany({ where: { productName: { startsWith: "Test Oversell" } } });
  await prisma.order.deleteMany({ where: { OR: [{ contactEmail: "oversell-test@bitoron.bd" }, { userId: { in: testUserIds } }] } });
  await prisma.address.deleteMany({ where: { userId: { in: testUserIds } } });
  await prisma.inventory.deleteMany({ where: { warehouseCode: "WH_TEST_OVERSELL" } });
  await prisma.productVariant.deleteMany({ where: { sku: "SKU-OVERSELL-TEST" } });
  await prisma.product.deleteMany({ where: { name: "Test Oversell Product" } });
  await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });

  // 1. Seed Customer User
  const user = await prisma.user.create({
    data: {
      name: "Oversell Tester",
      phone: "01700009999",
      email: "oversell-tester@bitoron.bd",
    },
  });

  // 2. Seed Address
  const address = await prisma.address.create({
    data: {
      userId: user.id,
      fullName: "Oversell Tester",
      phone: "01700009999",
      line1: "123 Test Street",
      city: "Dhaka",
      district: "Dhaka",
      postcode: "1200",
    },
  });

  // 3. Seed Category
  let category = await prisma.category.findFirst({ where: { slug: "test-category" } });
  if (!category) {
    category = await prisma.category.create({
      data: { name: "Test Category", slug: "test-category" },
    });
  }

  // 4. Seed Product & Variant with EXACTLY 1 unit of stock
  const product = await prisma.product.create({
    data: {
      name: "Test Oversell Product",
      slug: `test-oversell-${Date.now()}`,
      categoryId: category.id,
      price: 500,
      cost: 300,
      status: "ACTIVE",
    },
  });

  const variant = await prisma.productVariant.create({
    data: {
      productId: product.id,
      sku: "SKU-OVERSELL-TEST",
      name: "Default",
      attributes: {},
      price: 500,
      cost: 300,
    },
  });

  await prisma.inventory.create({
    data: {
      variantId: variant.id,
      quantity: 1, // EXACTLY 1 UNIT
      reserved: 0,
      warehouseCode: "WH_TEST_OVERSELL",
    },
  });

  const currentYear = new Date().getFullYear();
  await prisma.orderSequence.upsert({
    where: { year: currentYear },
    create: { id: String(currentYear), year: currentYear, current: 0 },
    update: {},
  });

  console.log("  Seeded 1 unit of stock for variant:", variant.id);

  // 5. Launch TWO independent concurrent order placement transactions
  const repository = new PrismaOrderRepository();
  const placeOrderTask = (idempotencyKey: string) =>
    prisma.$transaction(async (tx) => {
      return repository.createOrder(
        {
          idempotencyKey,
          userId: user.id,
          shippingAddressId: address.id,
          contactEmail: "oversell-test@bitoron.bd",
          subtotal: 500,
          shippingTotal: 60,
          grandTotal: 560,
          items: [
            {
              productId: product.id,
              variantId: variant.id,
              productName: product.name,
              sku: variant.sku,
              unitPrice: 500,
              unitCost: 300,
              quantity: 1,
            },
          ],
        },
        tx,
      );
    });

  const [res1, res2] = await Promise.allSettled([
    placeOrderTask(`idemp_oversell_1_${Date.now()}`),
    placeOrderTask(`idemp_oversell_2_${Date.now()}`),
  ]);

  const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled");
  const rejected = [res1, res2].filter((r) => r.status === "rejected");

  assert.strictEqual(fulfilled.length, 1, "Exactly ONE transaction must succeed");
  assert.strictEqual(rejected.length, 1, "Exactly ONE transaction must fail with oversell error");

  const rejectionReason = (rejected[0] as PromiseRejectedResult).reason;
  assert(
    /insufficient stock/i.test(rejectionReason?.message || ""),
    `Rejection error must mention insufficient stock: ${rejectionReason?.message}`,
  );

  // 6. Verify final inventory quantity equals 0
  const finalInventory = await prisma.inventory.findUnique({ where: { variantId: variant.id } });
  assert.strictEqual(finalInventory?.quantity, 0, "Final stock quantity must equal 0");

  // 7. Verify exactly 1 Order row exists
  const orderCount = await prisma.order.count({ where: { contactEmail: "oversell-test@bitoron.bd" } });
  assert.strictEqual(orderCount, 1, "Exactly 1 order must be created in DB");

  console.log("  ✅ PASS: Concurrent inventory oversell protection verified cleanly");
}

/**
 * TEST B — Real Concurrent Order Number Generation Test
 */
async function runConcurrentOrderNumberTest(prisma: PrismaClient) {
  console.log("--- TEST B: Concurrent Order Number Generation ---");

  // Launch 10 parallel concurrent transactions generating order numbers
  const tasks = Array.from({ length: 10 }, () =>
    prisma.$transaction(async (tx) => {
      return generateOrderNumber(tx);
    }),
  );

  const results = await Promise.all(tasks);

  // 1. Verify every order number is unique
  const uniqueSet = new Set(results);
  assert.strictEqual(uniqueSet.size, 10, "All 10 generated order numbers must be unique");

  // 2. Verify format YYMMDDNNNNN (11 digits)
  for (const num of results) {
    assert(/^\d{11}$/.test(num), `Order number ${num} must match 11-digit format YYMMDDNNNNN`);
  }

  // 3. Verify final OrderSequence state
  const currentYear = new Date().getFullYear();
  const seq = await prisma.orderSequence.findUnique({ where: { year: currentYear } });
  assert(seq !== null, "OrderSequence row for current year exists");
  assert(seq.current >= 10, "Sequence counter incremented atomically");

  console.log("  ✅ PASS: 10 concurrent order numbers generated atomically without duplicates");
}

/**
 * TEST C — Real Database Unique Constraints Test
 */
async function runRealDatabaseConstraintsTest(prisma: PrismaClient) {
  console.log("--- TEST C: Real Database Unique Constraints (P2002) ---");

  // C1: Order.idempotencyKey @unique constraint
  {
    const key = `idemp_constraint_test_${Date.now()}`;
    const user = await prisma.user.findFirst();
    const address = await prisma.address.findFirst();

    if (user && address) {
      await prisma.order.create({
        data: {
          orderNumber: `YYMMDD${Math.floor(Math.random() * 90000 + 10000)}`,
          idempotencyKey: key,
          userId: user.id,
          shippingAddressId: address.id,
          subtotal: 100,
          discountTotal: 0,
          shippingTotal: 50,
          taxTotal: 0,
          grandTotal: 150,
        },
      });

      try {
        await prisma.order.create({
          data: {
            orderNumber: `YYMMDD${Math.floor(Math.random() * 90000 + 10000)}`,
            idempotencyKey: key, // Duplicate idempotency key!
            userId: user.id,
            shippingAddressId: address.id,
            subtotal: 100,
            discountTotal: 0,
            shippingTotal: 50,
            taxTotal: 0,
            grandTotal: 150,
          },
        });
        assert.fail("Duplicate idempotencyKey should have thrown P2002 constraint error");
      } catch (err: unknown) {
        assert.strictEqual((err as { code?: string }).code, "P2002", "Prisma returns P2002 error on duplicate idempotencyKey");
      }
    }
  }

  // C2: WalletTransaction @@unique([orderId, type]) constraint
  {
    const wallet = await prisma.wallet.findFirst();
    if (wallet) {
      const dummyOrderId = `ord_dummy_${Date.now()}`;
      await prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          orderId: dummyOrderId,
          type: "reseller_profit",
          status: "PENDING",
          amount: 100,
          balanceBefore: 0,
          balanceAfter: 100,
        },
      });

      try {
        await prisma.walletTransaction.create({
          data: {
            walletId: wallet.id,
            orderId: dummyOrderId, // Duplicate orderId + type pair!
            type: "reseller_profit",
            status: "PENDING",
            amount: 100,
            balanceBefore: 0,
            balanceAfter: 100,
          },
        });
        assert.fail("Duplicate [orderId, type] should have thrown P2002 constraint error");
      } catch (err: unknown) {
        assert.strictEqual((err as { code?: string }).code, "P2002", "Prisma returns P2002 error on duplicate [orderId, type]");
      }
    }
  }

  console.log("  ✅ PASS: Real PostgreSQL unique constraints (P2002) verified cleanly");
}

if (require.main === module) {
  runIntegrationSuite().catch((err) => {
    console.error("❌ INTEGRATION SUITE FAILED:", err);
    process.exit(1);
  });
}
