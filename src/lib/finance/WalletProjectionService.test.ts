import assert from "node:assert";
import type { Prisma, WalletTransaction, WithdrawalRequest } from "@prisma/client";
import { walletProjectionService } from "./WalletProjectionService";

/**
 * Unit regression tests for WalletProjectionService balance projection rules.
 * Runs in-memory via mock dbClient object without touching database or Prisma network.
 */
export async function runWalletProjectionTests() {
  console.log("=== WALLET PROJECTION SERVICE REGRESSION TESTS ===");

  function createMockDbClient(
    transactions: Partial<WalletTransaction>[],
    withdrawalRequests: Partial<WithdrawalRequest>[] = [],
    walletOverrides: Record<string, unknown> = {},
  ): Prisma.TransactionClient {
    return {
      wallet: {
        findUnique: async (args: {
          include?: {
            withdrawalRequests?: {
              where?: { id?: { not?: string } };
            };
          };
        }) => {
          const excludedId = args?.include?.withdrawalRequests?.where?.id?.not;
          const filteredRequests = excludedId
            ? withdrawalRequests.filter((req) => req.id !== excludedId)
            : withdrawalRequests;

          return {
            id: "w_mock_123",
            userId: "usr_mock_123",
            totalBalance: 0,
            heldBalance: 0,
            availableBalance: 0,
            outstandingDue: 0,
            currency: "BDT",
            transactions,
            withdrawalRequests: filteredRequests,
            ...walletOverrides,
          };
        },
      },
    } as unknown as Prisma.TransactionClient;
  }

  // 1. Initial Empty Wallet
  {
    const dbClient = createMockDbClient([]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 0, "Empty wallet total balance is 0");
    assert.strictEqual(proj.heldBalance, 0, "Empty wallet held balance is 0");
    assert.strictEqual(proj.availableBalance, 0, "Empty wallet available balance is 0");
    assert.strictEqual(proj.pendingProfit, 0, "Empty wallet pending profit is 0");
    assert.strictEqual(proj.lifetimeEarnings, 0, "Empty wallet lifetime earnings is 0");
    console.log("  ✅ PASS: 1. Initial empty wallet projection");
  }

  // 2. Completed Deposit
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 1000 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 1000, "Deposit adds 1000 to totalBalance");
    assert.strictEqual(proj.heldBalance, 0, "Deposit does not change heldBalance");
    assert.strictEqual(proj.availableBalance, 1000, "Available balance equals totalBalance");
    console.log("  ✅ PASS: 2. Completed deposit projection");
  }

  // 3. Active HELD Security Deposit
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 1000 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
      { type: "hold", amount: 300 as unknown as WalletTransaction["amount"], status: "HELD" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 1000, "Total balance remains 1000 under active hold");
    assert.strictEqual(proj.heldBalance, 300, "Held balance is 300 for status HELD");
    assert.strictEqual(proj.availableBalance, 700, "Available balance is 1000 - 300 = 700");
    console.log("  ✅ PASS: 3. Active HELD security deposit projection");
  }

  // 4. RELEASED Hold (Pre-shipment Cancellation)
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 1000 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
      { type: "hold", amount: 300 as unknown as WalletTransaction["amount"], status: "RELEASED" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 1000, "Total balance remains 1000 for RELEASED hold");
    assert.strictEqual(proj.heldBalance, 0, "RELEASED hold is not counted in heldBalance");
    assert.strictEqual(proj.availableBalance, 1000, "Available balance returns to 1000 without double credit");
    console.log("  ✅ PASS: 4. RELEASED hold projection");
  }

  // 5. CONSUMED Hold (Shipped/Settled Order)
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 1000 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
      { type: "hold", amount: 300 as unknown as WalletTransaction["amount"], status: "CONSUMED" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 700, "CONSUMED hold subtracts 300 from totalBalance");
    assert.strictEqual(proj.heldBalance, 0, "CONSUMED hold is not counted in heldBalance");
    assert.strictEqual(proj.availableBalance, 700, "Available balance reflects consumed hold");
    console.log("  ✅ PASS: 5. CONSUMED hold projection");
  }

  // 6. Pending Profit Lifecycle
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 500 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
      { type: "reseller_profit", amount: 200 as unknown as WalletTransaction["amount"], status: "PENDING" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 500, "PENDING profit is not yet in totalBalance");
    assert.strictEqual(proj.pendingProfit, 200, "PENDING profit is recorded in pendingProfit");
    assert.strictEqual(proj.lifetimeEarnings, 200, "PENDING profit increases lifetimeEarnings");
    assert.strictEqual(proj.availableBalance, 500, "PENDING profit is not spendable in availableBalance");
    console.log("  ✅ PASS: 6. PENDING profit projection");
  }

  // 7. Completed Profit Lifecycle
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 500 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
      { type: "reseller_profit", amount: 200 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 700, "COMPLETED profit increases totalBalance to 700");
    assert.strictEqual(proj.pendingProfit, 0, "COMPLETED profit is no longer in pendingProfit");
    assert.strictEqual(proj.lifetimeEarnings, 200, "COMPLETED profit increases lifetimeEarnings");
    assert.strictEqual(proj.availableBalance, 700, "COMPLETED profit increases availableBalance");
    console.log("  ✅ PASS: 7. COMPLETED profit projection");
  }

  // 8. Reversed Profit Lifecycle
  {
    const dbClient = createMockDbClient([
      { type: "deposit", amount: 500 as unknown as WalletTransaction["amount"], status: "COMPLETED" },
      { type: "reseller_profit", amount: 200 as unknown as WalletTransaction["amount"], status: "REVERSED" },
    ]);
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 500, "REVERSED profit adds 0 to totalBalance");
    assert.strictEqual(proj.pendingProfit, 0, "REVERSED profit adds 0 to pendingProfit");
    assert.strictEqual(proj.lifetimeEarnings, 0, "REVERSED profit adds 0 to lifetimeEarnings");
    assert.strictEqual(proj.availableBalance, 500, "REVERSED profit adds 0 to availableBalance");
    console.log("  ✅ PASS: 8. REVERSED profit projection");
  }

  // 9. Pending Withdrawal Request Reservation
  {
    const dbClient = createMockDbClient(
      [{ type: "deposit", amount: 1000 as unknown as WalletTransaction["amount"], status: "COMPLETED" }],
      [{ id: "wreq_1", amount: 400 as unknown as WithdrawalRequest["amount"], status: "Pending" }],
    );
    const proj = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient);
    assert.strictEqual(proj.totalBalance, 1000, "Total balance remains 1000");
    assert.strictEqual(proj.availableBalance, 600, "Pending withdrawal reserves 400, leaving 600 available");
    console.log("  ✅ PASS: 9. Pending withdrawal request reservation");
  }

  // 10. Excluding Withdrawal Request ID for Approval Check
  {
    const dbClient = createMockDbClient(
      [{ type: "deposit", amount: 1000 as unknown as WalletTransaction["amount"], status: "COMPLETED" }],
      [{ id: "wreq_target", amount: 1000 as unknown as WithdrawalRequest["amount"], status: "Pending" }],
    );
    const projExcluded = await walletProjectionService.getProjectedBalance("usr_mock_123", dbClient, "wreq_target");
    assert.strictEqual(projExcluded.availableBalance, 1000, "Excluding target request unreserves its amount for approval check");
    console.log("  ✅ PASS: 10. Withdrawal request exclusion parameter");
  }

  console.log("✅ ALL WALLET PROJECTION TESTS PASSED!\n");
}

if (require.main === module) {
  runWalletProjectionTests().catch((err) => {
    console.error("❌ WALLET PROJECTION TEST FAILED:", err);
    process.exit(1);
  });
}
