import assert from "node:assert";
// Type-only imports are erased at runtime. Every application module that
// reaches the shared Prisma singleton is loaded with a dynamic import in
// loadAppModules(), strictly AFTER the test database boundary is installed.
import type { PrismaClient } from "@prisma/client";
import type { PrismaOrderRepository } from "../src/lib/repositories/prisma/PrismaOrderRepository";
import type { walletProjectionService } from "../src/lib/finance/WalletProjectionService";
import type { appendManualWalletCredit } from "../src/lib/finance/manualCredit";
import type { auth } from "../src/lib/auth/betterAuth";
import { generateOrderNumber } from "../src/lib/orders/orderNumber";
import { createPhoneEmail } from "../src/lib/auth/validation";
import {
  IntegrationDbSafetyError,
  assertAppClientIsTestClient,
  describeDatabaseUrl,
  installIntegrationTestDatabase,
} from "./integration-test-db";

/**
 * Real PostgreSQL Concurrency & Database Constraint Integration Test Suite.
 *
 * SAFETY INVARIANT:
 * This suite requires a dedicated, disposable, LOCAL PostgreSQL database
 * specified via `process.env.TEST_DATABASE_URL`
 * (e.g. `postgresql://postgres:postgres@localhost:5432/bitoron_test`).
 *
 * It fails closed: installIntegrationTestDatabase() (scripts/integration-test-db.ts)
 * refuses to run without a safe local TEST_DATABASE_URL, points DATABASE_URL at
 * it for this process, installs the test client as the application's shared
 * Prisma singleton and verifies — by identity and by a live current_database()
 * query — that the suite's client and the app layer (Better Auth, wallet
 * projection, order repository) reach the same test database. No code path in
 * this suite can fall back to the `.env` DATABASE_URL.
 */

interface AppModules {
  PrismaOrderRepository: typeof PrismaOrderRepository;
  walletProjectionService: typeof walletProjectionService;
  appendManualWalletCredit: typeof appendManualWalletCredit;
  auth: typeof auth;
}

let appModules: AppModules | null = null;

/** Loads the app modules that use the shared Prisma singleton. Boundary must already be installed. */
async function loadAppModules(): Promise<AppModules> {
  const [orderRepo, projection, manualCredit, betterAuth] = await Promise.all([
    import("../src/lib/repositories/prisma/PrismaOrderRepository"),
    import("../src/lib/finance/WalletProjectionService"),
    import("../src/lib/finance/manualCredit"),
    import("../src/lib/auth/betterAuth"),
  ]);
  return {
    PrismaOrderRepository: orderRepo.PrismaOrderRepository,
    walletProjectionService: projection.walletProjectionService,
    appendManualWalletCredit: manualCredit.appendManualWalletCredit,
    auth: betterAuth.auth,
  };
}

function app(): AppModules {
  if (!appModules) {
    throw new IntegrationDbSafetyError("Application modules used before the integration test database boundary was installed.");
  }
  return appModules;
}

export async function runIntegrationSuite() {
  console.log("\n=======================================================");
  console.log("  BITORON REAL POSTGRESQL INTEGRATION TEST RUNNER  ");
  console.log("=======================================================\n");

  let prisma: PrismaClient;
  let testDatabaseUrl: string;
  try {
    let target: { url: string };
    ({ prisma, target } = await installIntegrationTestDatabase());
    testDatabaseUrl = target.url;
  } catch (err) {
    if (err instanceof IntegrationDbSafetyError) {
      console.error(`❌ SAFETY FAILURE: ${err.message}`);
      console.error(`   TEST_DATABASE_URL: ${describeDatabaseUrl(process.env.TEST_DATABASE_URL)}`);
      console.error("   Integration tests can only run against a dedicated local disposable database.");
      console.error("   Example: TEST_DATABASE_URL=\"postgresql://postgres:pass@localhost:5432/bitoron_test\"\n");
      process.exit(1);
    }
    throw err;
  }

  try {
    appModules = await loadAppModules();
    // Loading Better Auth & co. must not have swapped the shared client.
    await assertAppClientIsTestClient(prisma);

    await runConcurrentInventoryOversellTest(prisma);
    await runConcurrentOrderNumberTest(prisma);
    await runRealDatabaseConstraintsTest(prisma);
    await runRegistrationAuthTests(prisma);
    await runWalletLedgerConsistencyTests(prisma);
    await runManualCreditIdempotencyTests(prisma);
    await runOrderUserIdFkTests(prisma);

    // Loaded only after the boundary (it imports app modules that use the shared Prisma singleton).
    // Runs LAST: it performs real restores (drop + recreate of application tables) on the test database.
    const { runBackupRecoveryIntegrationTests } = await import("./integration/backupRecovery.integration");
    await runBackupRecoveryIntegrationTests(prisma, testDatabaseUrl);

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
  const repository = new (app().PrismaOrderRepository)();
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

/**
 * Phase A helpers — test users are all marked with dedicated 01700008xxx phone
 * numbers / @test.bitoron.bd emails so cleanup can never touch real QA rows.
 */
const PHASEA_AUTH_PHONES = ["01700008001", "01700008002", "01700008003", "01700008004"];
const PHASEA_WALLET_PHONE = "01700008010";
const PHASEA_IDEM_PHONE = "01700008030";
const PHASEA_FK_PHONE = "01700008020";
const PHASEA_FK_ORDER_PREFIX = "PHASEA-FK-";

async function deleteUsersCascade(prisma: PrismaClient, phones: string[]) {
  const users = await prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (!ids.length) return;
  await prisma.session.deleteMany({ where: { userId: { in: ids } } });
  await prisma.account.deleteMany({ where: { userId: { in: ids } } });
  await prisma.userRole.deleteMany({ where: { userId: { in: ids } } });
  await prisma.verificationToken.deleteMany({
    where: { identifier: { in: [...phones.map((p) => createPhoneEmail(p)), ...ids] } },
  });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

/**
 * Calls the REAL Better Auth instance configured in src/lib/auth/betterAuth.ts
 * (Prisma adapter, phone additional field, databaseHooks before-hook) so the
 * sign-up path under test is the production one, not a simulation.
 *
 * A distinct TEST-NET-3 x-forwarded-for per call keeps every request in its
 * own Better Auth rate-limit bucket (sign-up allows 3 per 10s per IP).
 */
async function signUpViaRealAuth(
  body: { email: string; password: string; name: string; phone: string },
  clientIp: string,
) {
  return app().auth.api.signUpEmail({
    body,
    headers: new Headers({ origin: "https://bitoron.bd", "x-forwarded-for": clientIp }),
  });
}

/**
 * TEST D — Phase A registration.
 *   D1 reproduces the historical "Failed to create user when tried to create
 *      an account": Better Auth pre-checks duplicates by EMAIL only, so a
 *      duplicate PHONE reaches Prisma and the P2002 on User_phone_key is
 *      collapsed into the generic library message.
 *   D2 proves email is optional end-to-end: a blank email becomes the
 *      {phone}@phone.bitoron.bd sentinel, the row persists it, and autoSignIn
 *      creates the session (registration → authentication flow).
 *   D3 proves duplicate EMAILS do produce Better Auth's actionable
 *      "User already exists" (what the client-side mapper keys off).
 */
async function runRegistrationAuthTests(prisma: PrismaClient) {
  console.log("--- TEST D: Registration through real Better Auth stack (Phase A) ---");

  await deleteUsersCascade(prisma, PHASEA_AUTH_PHONES);

  // D1: duplicate phone → generic "Failed to create user" (historical bug)
  {
    await prisma.user.create({
      data: { name: "Phase A Dup", phone: "01700008001", email: "phasea-r1@test.bitoron.bd", status: "ACTIVE" },
    });

    let message = "";
    try {
      await signUpViaRealAuth(
        { email: `phasea-dup-${Date.now()}@test.bitoron.bd`, password: "Password!123", name: "Second Try", phone: "01700008001" },
        "203.0.113.11",
      );
      assert.fail("signUpEmail with a duplicate phone must fail");
    } catch (err) {
      message = (err as Error).message || "";
    }
    assert.match(
      message,
      /failed to create user/i,
      `duplicate phone must surface Better Auth's generic failure (historical symptom), got: ${message}`,
    );
    console.log("  ✅ PASS: D1 duplicate phone reproduces the historical generic 'Failed to create user'");
  }

  // D2: email-less sign-up via sentinel + autoSignIn session
  {
    const phone = "01700008002";
    const res = (await signUpViaRealAuth(
      { email: createPhoneEmail(phone), password: "Password!123", name: "Phone Only", phone },
      "203.0.113.12",
    )) as { user?: { id?: string } };

    const createdId = res?.user?.id;
    assert.ok(createdId, "signUpEmail returns the created user");
    const row = await prisma.user.findUnique({ where: { id: createdId } });
    assert.ok(row, "user row persisted");
    assert.strictEqual(row.phone, phone, "phone persisted as the real identifier");
    assert.strictEqual(row.email, createPhoneEmail(phone), "blank email stored as the phone sentinel");

    const sessionCount = await prisma.session.count({ where: { userId: createdId } });
    assert.strictEqual(sessionCount, 1, "autoSignIn must create exactly one session at sign-up");
    const accountCount = await prisma.account.count({ where: { userId: createdId } });
    assert.strictEqual(accountCount, 1, "credential account row created (phone-or-email login enabled)");
    console.log("  ✅ PASS: D2 email-less sign-up stores sentinel email and auto-creates the session");
  }

  // D3: duplicate email → actionable "User already exists"
  {
    await signUpViaRealAuth(
      { email: createPhoneEmail("01700008003"), password: "Password!123", name: "First", phone: "01700008003" },
      "203.0.113.13",
    );

    let message = "";
    try {
      await signUpViaRealAuth(
        { email: createPhoneEmail("01700008003"), password: "Password!123", name: "Second", phone: "01700008004" },
        "203.0.113.14",
      );
      assert.fail("signUpEmail with a duplicate email must fail");
    } catch (err) {
      message = (err as Error).message || "";
    }
    assert.match(message, /already exist/i, `duplicate email must produce the actionable message, got: ${message}`);
    console.log("  ✅ PASS: D3 duplicate email yields the actionable 'User already exists' message");
  }

  await deleteUsersCascade(prisma, PHASEA_AUTH_PHONES);
}

/**
 * TEST E — Phase A wallet ledger consistency: manual credits append exactly the
 * rows addWalletBalanceAction writes (projection-derived balanceBefore/After),
 * the projection equals the ledger sum, and the stored Wallet columns are
 * never the source of truth (append-only ledger architecture).
 */
async function runWalletLedgerConsistencyTests(prisma: PrismaClient) {
  console.log("--- TEST E: Wallet ledger consistency (Phase A) ---");

  await deleteUsersCascade(prisma, [PHASEA_WALLET_PHONE]);
  const priorUser = await prisma.user.findUnique({ where: { phone: PHASEA_WALLET_PHONE }, select: { id: true } });
  if (priorUser) await prisma.wallet.deleteMany({ where: { userId: priorUser.id } });

  const user = await prisma.user.create({
    data: { name: "Phase A Wallet", phone: PHASEA_WALLET_PHONE, email: "phasea-w@test.bitoron.bd", status: "ACTIVE" },
  });
  const reseller = await prisma.reseller.create({
    data: { userId: user.id, status: "ACTIVE", verificationStatus: "APPROVED" },
  });
  const wallet = await prisma.wallet.create({
    data: { userId: user.id, resellerId: reseller.id, currency: "BDT" },
  });

  // Two sequential manual credits, written exactly the way the admin action
  // writes them: projection-derived before/after inside one transaction.
  for (const amount of [1500, 500]) {
    await prisma.$transaction(async (tx) => {
      const projection = await app().walletProjectionService.getProjectedBalance(user.id, tx);
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "deposit",
          status: "COMPLETED",
          amount,
          balanceBefore: projection.availableBalance,
          balanceAfter: projection.availableBalance + amount,
          remarks: "Phase A ledger consistency test",
          description: "Phase A ledger consistency test",
        },
      });
    });
  }

  const rows = await prisma.walletTransaction.findMany({
    where: { walletId: wallet.id },
    orderBy: { createdAt: "asc" },
  });
  assert.strictEqual(rows.length, 2, "exactly two ledger rows appended");
  assert.strictEqual(Number(rows[0].balanceBefore), 0);
  assert.strictEqual(Number(rows[0].balanceAfter), 1500);
  assert.strictEqual(Number(rows[1].balanceBefore), 1500, "balanceBefore chains to previous balanceAfter");
  assert.strictEqual(Number(rows[1].balanceAfter), 2000);

  const projection = await app().walletProjectionService.getProjectedBalance(user.id, prisma);
  assert.strictEqual(projection.availableBalance, 2000, "projected balance equals the ledger sum");

  const stored = await prisma.wallet.findUnique({ where: { id: wallet.id } });
  assert.strictEqual(
    Number(stored?.availableBalance),
    0,
    "stored column must stay untouched — the ledger is the source of truth",
  );

  await prisma.walletTransaction.deleteMany({ where: { walletId: wallet.id } });
  await prisma.wallet.deleteMany({ where: { id: wallet.id } });
  await prisma.reseller.deleteMany({ where: { id: reseller.id } });
  await prisma.user.deleteMany({ where: { id: user.id } });

  console.log("  ✅ PASS: manual credits append coherent ledger rows; projection matches; stored columns untouched");
}

/**
 * TEST E2 — Phase A manual-credit idempotency: the server-side guarantee that
 * a retried balance addition can never double-credit. appendManualWalletCredit
 * is the exact write path addWalletBalanceAction uses; calling it twice with
 * the same reference must append ONE ledger row, while a different reference
 * is a genuinely new credit.
 */
async function runManualCreditIdempotencyTests(prisma: PrismaClient) {
  console.log("--- TEST E2: Manual credit idempotency (Phase A) ---");

  await deleteUsersCascade(prisma, [PHASEA_IDEM_PHONE]);
  const priorUser = await prisma.user.findUnique({ where: { phone: PHASEA_IDEM_PHONE }, select: { id: true } });
  if (priorUser) await prisma.wallet.deleteMany({ where: { userId: priorUser.id } });

  const user = await prisma.user.create({
    data: { name: "Phase A Idem", phone: PHASEA_IDEM_PHONE, email: "phasea-idem@test.bitoron.bd", status: "ACTIVE" },
  });
  const reseller = await prisma.reseller.create({
    data: { userId: user.id, status: "ACTIVE", verificationStatus: "APPROVED" },
  });
  const wallet = await prisma.wallet.create({
    data: { userId: user.id, resellerId: reseller.id, currency: "BDT" },
  });

  const reference = "phasea-idem-test:retry-intent";

  // First submission of the intent → appended
  const first = await app().appendManualWalletCredit(prisma, {
    walletId: wallet.id,
    amount: 1000,
    reference,
    createdBy: user.id,
  });
  assert.strictEqual(first.appended, true);
  assert.strictEqual(first.balanceAfter, 1000);

  // Retry of the SAME intent (e.g. admin clicked save again after a later
  // step failed) → server-side no-op, not a second credit
  const retry = await app().appendManualWalletCredit(prisma, {
    walletId: wallet.id,
    amount: 1000,
    reference,
    createdBy: user.id,
  });
  assert.strictEqual(retry.appended, false, "retry with the same reference must be a no-op replay");
  assert.strictEqual(retry.balanceAfter, 1000, "replay reports the unchanged current balance");

  let rowCount = await prisma.walletTransaction.count({ where: { walletId: wallet.id } });
  assert.strictEqual(rowCount, 1, "exactly one ledger row for the retried intent");

  // A different reference is a genuinely new credit and appends normally
  const second = await app().appendManualWalletCredit(prisma, {
    walletId: wallet.id,
    amount: 500,
    reference: "phasea-idem-test:new-intent",
    createdBy: user.id,
  });
  assert.strictEqual(second.appended, true);
  assert.strictEqual(second.balanceAfter, 1500);

  rowCount = await prisma.walletTransaction.count({ where: { walletId: wallet.id } });
  assert.strictEqual(rowCount, 2);

  const projection = await app().walletProjectionService.getProjectedBalance(user.id, prisma);
  assert.strictEqual(projection.availableBalance, 1500, "projection equals the deduplicated ledger sum");

  await prisma.walletTransaction.deleteMany({ where: { walletId: wallet.id } });
  await prisma.wallet.deleteMany({ where: { id: wallet.id } });
  await prisma.reseller.deleteMany({ where: { id: reseller.id } });
  await prisma.user.deleteMany({ where: { id: user.id } });

  console.log("  ✅ PASS: same-reference retry appends once; distinct reference credits normally");
}

/**
 * TEST F — Phase A Order_userId_fkey: a non-existent userId is rejected by the
 * database FK (the exact failure the historical `guest_<timestamp>` placeholder
 * produced), while session-derived and guest-fallback user ids satisfy it.
 */
async function runOrderUserIdFkTests(prisma: PrismaClient) {
  console.log("--- TEST F: Order_userId_fkey integrity (Phase A) ---");

  // Pre-clean any leftovers from an interrupted earlier run
  await prisma.order.deleteMany({ where: { orderNumber: { startsWith: PHASEA_FK_ORDER_PREFIX } } });
  await deleteUsersCascade(prisma, [PHASEA_FK_PHONE]);

  const suffix = `${Date.now()}`;
  const user = await prisma.user.create({
    data: { name: "Phase A FK", phone: PHASEA_FK_PHONE, email: "phasea-fk@test.bitoron.bd", status: "ACTIVE" },
  });
  const address = await prisma.address.create({
    data: {
      userId: user.id,
      fullName: "Phase A FK",
      phone: PHASEA_FK_PHONE,
      line1: "1 Test Street",
      city: "Dhaka",
      district: "Dhaka",
      postcode: "1200",
    },
  });
  const orderBase = {
    shippingAddressId: address.id,
    subtotal: 100,
    discountTotal: 0,
    shippingTotal: 50,
    taxTotal: 0,
    grandTotal: 150,
  };

  // F1: placeholder/non-existent userId → P2003 on the FK
  {
    try {
      await prisma.order.create({
        data: { orderNumber: `${PHASEA_FK_ORDER_PREFIX}GHOST-${suffix}`, userId: `guest_${suffix}`, ...orderBase },
      });
      assert.fail("order.create with a non-existent userId must be rejected");
    } catch (err) {
      assert.strictEqual((err as { code?: string }).code, "P2003", "FK violation must surface as Prisma P2003");
      assert.ok(
        JSON.stringify(err).includes("userId") || /foreign key/i.test((err as Error).message),
        "error must identify the userId foreign key",
      );
    }
    console.log("  ✅ PASS: F1 non-existent userId rejected with P2003 (historical Order_userId_fkey symptom)");
  }

  // F2: a real persisted user id satisfies the FK
  {
    const order = await prisma.order.create({
      data: { orderNumber: `${PHASEA_FK_ORDER_PREFIX}REAL-${suffix}`, userId: user.id, ...orderBase },
    });
    assert.strictEqual(order.userId, user.id);
    console.log("  ✅ PASS: F2 real persisted User.id satisfies Order_userId_fkey");
  }

  // F3: the shared guest fallback account (find-or-create, as checkout does) satisfies the FK
  {
    let guest = await prisma.user.findFirst({ where: { email: "guest@bitoron.bd" } });
    const createdGuest = !guest;
    if (!guest) {
      guest = await prisma.user.create({
        data: { name: "Guest", email: "guest@bitoron.bd", phone: "+8800000000000", status: "ACTIVE" },
      });
    }
    let guestAddress = await prisma.address.findFirst({ where: { userId: guest.id } });
    if (!guestAddress) {
      guestAddress = await prisma.address.create({
        data: {
          userId: guest.id,
          fullName: "Guest",
          phone: "+8800000000000",
          line1: "1 Test Street",
          city: "Dhaka",
          district: "Dhaka",
          postcode: "1200",
        },
      });
    }
    const guestOrder = await prisma.order.create({
      data: {
        orderNumber: `${PHASEA_FK_ORDER_PREFIX}GUEST-${suffix}`,
        userId: guest.id,
        shippingAddressId: guestAddress.id,
        subtotal: 100,
        discountTotal: 0,
        shippingTotal: 50,
        taxTotal: 0,
        grandTotal: 150,
      },
    });
    assert.strictEqual(guestOrder.userId, guest.id);
    console.log("  ✅ PASS: F3 guest fallback account satisfies Order_userId_fkey");

    await prisma.order.deleteMany({ where: { orderNumber: { startsWith: PHASEA_FK_ORDER_PREFIX } } });
    if (createdGuest) {
      await prisma.address.deleteMany({ where: { userId: guest.id } });
      await prisma.user.deleteMany({ where: { id: guest.id } });
    }
  }

  await prisma.address.deleteMany({ where: { userId: user.id } });
  await prisma.user.deleteMany({ where: { id: user.id } });
}


if (require.main === module) {
  runIntegrationSuite().catch((err) => {
    console.error("❌ INTEGRATION SUITE FAILED:", err);
    process.exit(1);
  });
}
