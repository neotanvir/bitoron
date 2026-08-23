import assert from "node:assert";
import type { Prisma, WalletTransaction, WithdrawalRequest } from "@prisma/client";
import { walletProjectionService } from "./WalletProjectionService";

/**
 * Unit regression tests for Reseller Early Settlement of Pending Profit.
 * Tests lock mechanics, balance projections, and maturity release exclusion rules.
 */
export async function runEarlySettlementUnitTests() {
  console.log("=== RESELLER EARLY SETTLEMENT REGRESSION TESTS ===");

  function createMockDbClient(
    transactions: Partial<WalletTransaction>[],
    withdrawalRequests: Partial<WithdrawalRequest>[] = [],
  ): Prisma.TransactionClient {
    return {
      wallet: {
        findUnique: async () => {
          return {
            id: "w_mock_reseller",
            userId: "usr_mock_reseller",
            totalBalance: 0,
            heldBalance: 0,
            availableBalance: 0,
            outstandingDue: 0,
            currency: "BDT",
            transactions,
            withdrawalRequests,
          };
        },
      },
    } as unknown as Prisma.TransactionClient;
  }

  // 1. Projection Breakdown: Unlocked vs Requested Pending Profit (Option A)
  {
    const transactions: Partial<WalletTransaction>[] = [
      { id: "tx_1", type: "reseller_profit", status: "PENDING", amount: 251 as unknown as Prisma.Decimal, withdrawalRequestId: null },
      { id: "tx_2", type: "reseller_profit", status: "PENDING", amount: 150 as unknown as Prisma.Decimal, withdrawalRequestId: "wr_1001" },
    ];
    const withdrawalRequests: Partial<WithdrawalRequest>[] = [
      { id: "wr_1001", amount: 150 as unknown as Prisma.Decimal, status: "Pending", isEarlySettlement: true },
    ];

    const dbClient = createMockDbClient(transactions, withdrawalRequests);
    const projection = await walletProjectionService.getProjectedBalance("usr_mock_reseller", dbClient);

    assert.strictEqual(projection.pendingProfit, 401, "Total pending profit sum is 401 (251 + 150)");
    assert.strictEqual(projection.requestedPendingProfit, 150, "Requested pending profit is 150");
    assert.strictEqual(projection.withdrawablePendingProfit, 251, "Withdrawable pending profit is 251");
    assert.strictEqual(projection.availableBalance, 0, "Available balance remains 0 while profit is pending");
    console.log("  ✅ PASS: 1. Option A pending profit breakdown (Total, Requested, Withdrawable)");
  }

  // 2. Unlocking on Rejection Restores Withdrawable Pending Profit
  {
    // Initially locked
    const lockedTx: Partial<WalletTransaction>[] = [
      { id: "tx_1", type: "reseller_profit", status: "PENDING", amount: 251 as unknown as Prisma.Decimal, withdrawalRequestId: "wr_1002" },
    ];
    const dbClientLocked = createMockDbClient(lockedTx, []);
    const projLocked = await walletProjectionService.getProjectedBalance("usr_mock_reseller", dbClientLocked);
    assert.strictEqual(projLocked.withdrawablePendingProfit, 0);
    assert.strictEqual(projLocked.requestedPendingProfit, 251);

    // After rejection (withdrawalRequestId cleared to null)
    const unlockedTx: Partial<WalletTransaction>[] = [
      { id: "tx_1", type: "reseller_profit", status: "PENDING", amount: 251 as unknown as Prisma.Decimal, withdrawalRequestId: null },
    ];
    const dbClientUnlocked = createMockDbClient(unlockedTx, []);
    const projUnlocked = await walletProjectionService.getProjectedBalance("usr_mock_reseller", dbClientUnlocked);
    assert.strictEqual(projUnlocked.withdrawablePendingProfit, 251);
    assert.strictEqual(projUnlocked.requestedPendingProfit, 0);
    console.log("  ✅ PASS: 2. Rejection unlocks profit back to withdrawablePendingProfit");
  }

  // 3. Approval Transitions PENDING to COMPLETED (Matured / Available Balance)
  {
    const completedTx: Partial<WalletTransaction>[] = [
      { id: "tx_1", type: "reseller_profit", status: "COMPLETED", amount: 251 as unknown as Prisma.Decimal, withdrawalRequestId: "wr_1002" },
    ];
    const dbClientCompleted = createMockDbClient(completedTx, []);
    const projCompleted = await walletProjectionService.getProjectedBalance("usr_mock_reseller", dbClientCompleted);

    assert.strictEqual(projCompleted.pendingProfit, 0, "Pending profit is 0 after approval");
    assert.strictEqual(projCompleted.availableBalance, 251, "Available balance is 251 after approval");
    console.log("  ✅ PASS: 3. Approval transitions pending profit to COMPLETED available balance");
  }

  console.log("✅ ALL RESELLER EARLY SETTLEMENT REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runEarlySettlementUnitTests();
  } catch (err) {
    console.error("❌ EARLY SETTLEMENT TEST FAILED:", err);
    process.exit(1);
  }
}
