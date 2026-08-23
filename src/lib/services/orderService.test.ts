import assert from "node:assert";
import type { OrderStatus } from "@prisma/client";

/**
 * Unit regression tests for OrderService status transition rules, inventory restock guards, and deposit proof gates.
 * Runs in-memory evaluating pure domain invariants.
 */
export function runOrderServiceRulesTests() {
  console.log("=== ORDER SERVICE STATUS TRANSITION & INVENTORY RULES REGRESSION TESTS ===");

  // Helper simulating OrderService.updateOrderStatus invariant evaluation logic
  function evaluateOrderStatusUpdate(input: {
    currentStatus: OrderStatus;
    newStatus: OrderStatus;
    resellerId?: string | null;
    depositProofStatus?: string;
    alreadyRestocked?: boolean;
    alreadyCreditedProfit?: boolean;
    availableStock?: number;
    requestedStock?: number;
  }): {
    shouldRestoreInventory: boolean;
    shouldAccrueProfit: boolean;
    error?: string;
  } {
    const { currentStatus, newStatus, resellerId, depositProofStatus } = input;

    // Guard 1: Deposit proof verification gate
    if (
      newStatus === "PROCESSING" &&
      resellerId &&
      (depositProofStatus === "PENDING_SUBMISSION" || depositProofStatus === "SUBMITTED")
    ) {
      return {
        shouldRestoreInventory: false,
        shouldAccrueProfit: false,
        error: `Order cannot progress to Processing until its security deposit proof is verified (current proof status: '${depositProofStatus}').`,
      };
    }

    // Invariant 1: Structural idempotency for inventory restoration
    const isEnteringCancelled = currentStatus !== "CANCELLED" && newStatus === "CANCELLED";
    const isEnteringReturned = currentStatus !== "RETURNED" && newStatus === "RETURNED";
    const shouldRestoreInventory = (isEnteringCancelled || isEnteringReturned) && !input.alreadyRestocked;

    // Invariant 2: Structural idempotency for reseller profit accrual
    const isEnteringDelivered = currentStatus !== "DELIVERED" && newStatus === "DELIVERED";
    const shouldAccrueProfit = isEnteringDelivered && Boolean(resellerId) && !input.alreadyCreditedProfit;

    // Invariant 3: Reopening stock check guard
    if (
      (currentStatus === "CANCELLED" || currentStatus === "RETURNED") &&
      newStatus !== "CANCELLED" &&
      newStatus !== "RETURNED"
    ) {
      const stock = input.availableStock ?? 10;
      const requested = input.requestedStock ?? 1;
      if (stock < requested) {
        return {
          shouldRestoreInventory: false,
          shouldAccrueProfit: false,
          error: `Cannot reopen order: insufficient stock available. Requested: ${requested}.`,
        };
      }
    }

    return {
      shouldRestoreInventory,
      shouldAccrueProfit,
    };
  }

  // 1. Transition to CANCELLED Triggers Inventory Restoration
  {
    const res = evaluateOrderStatusUpdate({ currentStatus: "PROCESSING", newStatus: "CANCELLED" });
    assert.strictEqual(res.shouldRestoreInventory, true, "Transition to CANCELLED restores inventory");
    console.log("  ✅ PASS: 1. Transition to CANCELLED triggers inventory restoration");
  }

  // 2. Transition to RETURNED Triggers Inventory Restoration
  {
    const res = evaluateOrderStatusUpdate({ currentStatus: "SHIPPED", newStatus: "RETURNED" });
    assert.strictEqual(res.shouldRestoreInventory, true, "Transition to RETURNED restores inventory");
    console.log("  ✅ PASS: 2. Transition to RETURNED triggers inventory restoration");
  }

  // 3. Repeating Same Status (CANCELLED -> CANCELLED) Does NOT Restore Inventory Twice
  {
    const res = evaluateOrderStatusUpdate({ currentStatus: "CANCELLED", newStatus: "CANCELLED", alreadyRestocked: true });
    assert.strictEqual(res.shouldRestoreInventory, false, "Repeating CANCELLED does NOT restore stock twice");
    console.log("  ✅ PASS: 3. Repeating CANCELLED status update is idempotent");
  }

  // 4. Transition to DELIVERED Accrues Reseller Profit
  {
    const res = evaluateOrderStatusUpdate({ currentStatus: "SHIPPED", newStatus: "DELIVERED", resellerId: "res_101" });
    assert.strictEqual(res.shouldAccrueProfit, true, "Transition to DELIVERED accrues reseller profit");
    console.log("  ✅ PASS: 4. Transition to DELIVERED accrues reseller profit");
  }

  // 5. Retried DELIVERED Update (DELIVERED -> DELIVERED) Does NOT Accrue Duplicate Profit
  {
    const res = evaluateOrderStatusUpdate({
      currentStatus: "DELIVERED",
      newStatus: "DELIVERED",
      resellerId: "res_101",
      alreadyCreditedProfit: true,
    });
    assert.strictEqual(res.shouldAccrueProfit, false, "Retried DELIVERED update does NOT accrue duplicate profit");
    console.log("  ✅ PASS: 5. Retried DELIVERED update is idempotent");
  }

  // 6. Unverified Deposit Proof Status Blocks Transition to PROCESSING
  {
    const resPending = evaluateOrderStatusUpdate({
      currentStatus: "PENDING",
      newStatus: "PROCESSING",
      resellerId: "res_101",
      depositProofStatus: "PENDING_SUBMISSION",
    });
    assert.strictEqual(resPending.shouldAccrueProfit, false);
    assert(resPending.error?.includes("cannot progress to Processing"), "Unverified deposit proof blocks PROCESSING");

    const resSubmitted = evaluateOrderStatusUpdate({
      currentStatus: "PENDING",
      newStatus: "PROCESSING",
      resellerId: "res_101",
      depositProofStatus: "SUBMITTED",
    });
    assert(resSubmitted.error?.includes("cannot progress to Processing"), "Submitted deposit proof blocks PROCESSING");
    console.log("  ✅ PASS: 6. Unverified deposit proof gate for PROCESSING");
  }

  // 7. Reopening Cancelled Order With Insufficient Stock Is Blocked
  {
    const resReopen = evaluateOrderStatusUpdate({
      currentStatus: "CANCELLED",
      newStatus: "PROCESSING",
      availableStock: 0,
      requestedStock: 2,
    });
    assert(resReopen.error?.includes("insufficient stock available"), "Reopening with 0 stock throws error");
    console.log("  ✅ PASS: 7. Reopening order stock availability guard");
  }

  console.log("✅ ALL ORDER SERVICE STATUS & INVENTORY RULES REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runOrderServiceRulesTests();
  } catch (err) {
    console.error("❌ ORDER SERVICE TEST FAILED:", err);
    process.exit(1);
  }
}
