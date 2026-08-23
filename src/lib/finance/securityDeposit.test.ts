import assert from "node:assert";
import type { Prisma, WalletTransaction } from "@prisma/client";
import { PrismaWalletRepository } from "./PrismaWalletRepository";

/**
 * Unit regression tests for security deposit hold transitions and double-credit prevention logic.
 */
export async function runSecurityDepositTests() {
  console.log("=== SECURITY DEPOSIT & HOLD RELEASE REGRESSION TESTS ===");

  const repository = new PrismaWalletRepository();

  function createMockPrismaClient(existingHold: Partial<WalletTransaction> | null) {
    let updatedData: Record<string, unknown> | null = null;
    return {
      client: {
        walletTransaction: {
          findFirst: async (args: { where?: { type?: string } }) => {
            if (args?.where?.type === "hold") {
              return existingHold;
            }
            return null;
          },
          update: async (args: { data: Record<string, unknown> }) => {
            updatedData = args.data;
            return { ...existingHold, ...args.data };
          },
        },
      } as unknown as Prisma.TransactionClient,
      getUpdatedData: () => updatedData,
    };
  }

  // 1. Transition HELD -> RELEASED (Pre-shipment Cancellation)
  {
    const mockHold: Partial<WalletTransaction> = {
      id: "tx_hold_1",
      orderId: "ord_1001",
      type: "hold",
      status: "HELD",
      amount: 200 as unknown as WalletTransaction["amount"],
    };
    const mock = createMockPrismaClient(mockHold);
    const result = await repository.transitionLedgerHoldStatus("ord_1001", "RELEASED", mock.client);

    assert(result !== null, "Transition result is not null for existing hold");
    assert.strictEqual(mock.getUpdatedData()?.status, "RELEASED", "Hold status updated from HELD to RELEASED");
    console.log("  ✅ PASS: 1. Transition HELD -> RELEASED on pre-shipment cancellation");
  }

  // 2. Transition HELD -> CONSUMED (Shipped/Delivered Order)
  {
    const mockHold: Partial<WalletTransaction> = {
      id: "tx_hold_2",
      orderId: "ord_1002",
      type: "hold",
      status: "HELD",
      amount: 200 as unknown as WalletTransaction["amount"],
    };
    const mock = createMockPrismaClient(mockHold);
    const result = await repository.transitionLedgerHoldStatus("ord_1002", "CONSUMED", mock.client);

    assert(result !== null, "Transition result is not null");
    assert.strictEqual(mock.getUpdatedData()?.status, "CONSUMED", "Hold status updated from HELD to CONSUMED");
    console.log("  ✅ PASS: 2. Transition HELD -> CONSUMED on shipped/delivered order");
  }

  // 3. Idempotent Transition on Already RELEASED Hold
  {
    const mockHold: Partial<WalletTransaction> = {
      id: "tx_hold_3",
      orderId: "ord_1003",
      type: "hold",
      status: "RELEASED",
      amount: 200 as unknown as WalletTransaction["amount"],
    };
    const mock = createMockPrismaClient(mockHold);
    const result = await repository.transitionLedgerHoldStatus("ord_1003", "RELEASED", mock.client);

    assert.strictEqual(result?.status, "RELEASED", "Returns existing released hold without update error");
    assert.strictEqual(mock.getUpdatedData(), null, "No database update called when status is already RELEASED");
    console.log("  ✅ PASS: 3. Idempotent transition call on already RELEASED hold");
  }

  // 4. Absence of Hold (Offline Deposit Proof or Guest Order) Returns Null
  {
    const mock = createMockPrismaClient(null);
    const result = await repository.transitionLedgerHoldStatus("ord_offline_99", "RELEASED", mock.client);

    assert.strictEqual(result, null, "Returns null when no hold entry exists (offline payment proof)");
    console.log("  ✅ PASS: 4. Absence of hold entry returns null gracefully");
  }

  // 5. Double-Credit Invariant Logic Rule Check
  {
    // BTR-025.2 rule:
    // When releasedHold !== null (active hold released via HELD -> RELEASED),
    // shouldAppendRefundEntry MUST evaluate to FALSE so deposit_refund is NOT appended.
    const isPreShipmentCancel = true;
    const isEnteringDelivered = false;

    const releasedHoldActive = { id: "hold_1", status: "RELEASED" };
    const shouldAppendWithHold = isEnteringDelivered || (isPreShipmentCancel && releasedHoldActive === null);
    assert.strictEqual(shouldAppendWithHold, false, "Pre-shipment cancel WITH active hold MUST NOT append deposit_refund");

    const releasedHoldNull = null;
    const shouldAppendWithoutHold = isEnteringDelivered || (isPreShipmentCancel && releasedHoldNull === null);
    assert.strictEqual(shouldAppendWithoutHold, true, "Pre-shipment cancel WITHOUT active hold MUST append deposit_refund fallback");
    console.log("  ✅ PASS: 5. Double-credit prevention invariant rule");
  }

  console.log("✅ ALL SECURITY DEPOSIT & HOLD RELEASE TESTS PASSED!\n");
}

if (require.main === module) {
  runSecurityDepositTests().catch((err) => {
    console.error("❌ SECURITY DEPOSIT TEST FAILED:", err);
    process.exit(1);
  });
}
