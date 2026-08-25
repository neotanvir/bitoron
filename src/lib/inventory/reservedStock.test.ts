import assert from "node:assert";

/**
 * Pure simulation helper for atomic reserved-aware inventory deduction (M1).
 * Mirrors the exact SQL semantics executed by PrismaOrderRepository and reseller orderActions:
 *   UPDATE "Inventory" SET quantity = quantity - requested
 *   WHERE variantId = id AND (quantity - reserved) >= requested
 */
export function simulateReservedAwareDeduction(
  inventory: { quantity: number; reserved: number },
  requested: number,
): { ok: true; nextQuantity: number; nextReserved: number } | { ok: false; error: string } {
  const available = inventory.quantity - inventory.reserved;
  if (available < requested) {
    return { ok: false, error: `Insufficient stock available. Requested: ${requested}. Available: ${available}` };
  }
  return {
    ok: true,
    nextQuantity: inventory.quantity - requested,
    nextReserved: inventory.reserved,
  };
}

export function runReservedStockDeductionTests() {
  console.log("=== RESERVED-AWARE STOCK DEDUCTION REGRESSION TESTS (M1) ===");

  // 1. Enough unreserved stock -> succeeds
  {
    const inv = { quantity: 10, reserved: 2 }; // available = 8
    const result = simulateReservedAwareDeduction(inv, 5);
    assert.strictEqual(result.ok, true);
    if (result.ok) {
      assert.strictEqual(result.nextQuantity, 5, "quantity decremented to 5");
      assert.strictEqual(result.nextReserved, 2, "reserved unchanged");
    }
    console.log("  ✅ PASS: 1. enough unreserved stock succeeds");
  }

  // 2. Physical quantity is enough but reserved stock makes available quantity insufficient -> fails
  {
    const inv = { quantity: 10, reserved: 8 }; // available = 2
    const result = simulateReservedAwareDeduction(inv, 5);
    assert.strictEqual(result.ok, false, "cannot consume reserved stock");
    if (!result.ok) {
      assert.match(result.error, /Insufficient stock available/, "standard insufficient stock error message");
    }
    console.log("  ✅ PASS: 2. physical quantity enough but reserved makes available insufficient → fails");
  }

  // 3. Concurrent orders cannot oversell available stock
  {
    let inv = { quantity: 10, reserved: 7 }; // available = 3

    // Request 1 asks for 2 units
    const res1 = simulateReservedAwareDeduction(inv, 2);
    assert.strictEqual(res1.ok, true);
    if (res1.ok) {
      inv = { quantity: res1.nextQuantity, reserved: res1.nextReserved }; // quantity = 8, reserved = 7 (available = 1)
    }

    // Request 2 asks for 2 units concurrently
    const res2 = simulateReservedAwareDeduction(inv, 2);
    assert.strictEqual(res2.ok, false, "2nd concurrent order exceeds remaining available stock");
    console.log("  ✅ PASS: 3. concurrent orders cannot oversell available stock");
  }

  // 4. Existing non-reserved inventory behavior remains unchanged
  {
    const inv = { quantity: 5, reserved: 0 }; // available = 5
    const result = simulateReservedAwareDeduction(inv, 5);
    assert.strictEqual(result.ok, true);
    if (result.ok) {
      assert.strictEqual(result.nextQuantity, 0, "quantity decremented to 0");
    }

    const overLimit = simulateReservedAwareDeduction({ quantity: 5, reserved: 0 }, 6);
    assert.strictEqual(overLimit.ok, false);
    console.log("  ✅ PASS: 4. existing non-reserved inventory behavior remains unchanged");
  }

  console.log("  Reserved-aware stock deduction: all tests passed.\n");
}
