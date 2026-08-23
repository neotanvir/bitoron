import assert from "node:assert";
import {
  VALID_ORDER_TRANSITIONS,
  humanizeOrderStatus,
} from "./orderLifecycle";
import type { OrderStatus } from "@prisma/client";

/**
 * Unit regression tests for VALID_ORDER_TRANSITIONS matrix and humanizeOrderStatus.
 */
export function runOrderLifecycleUnitTests() {
  console.log("=== ORDER LIFECYCLE & STATUS TRANSITION MATRIX REGRESSION TESTS ===");

  function isValidTransition(from: OrderStatus, to: OrderStatus): boolean {
    const allowed = VALID_ORDER_TRANSITIONS[from] || [];
    return allowed.includes(to);
  }

  // 1. PENDING Allowed & Rejected Transitions
  assert(isValidTransition("PENDING", "HOLD_APPLIED"), "PENDING -> HOLD_APPLIED is valid");
  assert(isValidTransition("PENDING", "PROCESSING"), "PENDING -> PROCESSING is valid");
  assert(isValidTransition("PENDING", "CANCELLED"), "PENDING -> CANCELLED is valid");
  assert(!isValidTransition("PENDING", "DELIVERED"), "PENDING -> DELIVERED is rejected (skipping states)");
  assert(!isValidTransition("PENDING", "CLOSED"), "PENDING -> CLOSED is rejected");
  console.log("  ✅ PASS: 1. PENDING transition rules");

  // 2. PROCESSING Allowed & Rejected Transitions
  assert(isValidTransition("PROCESSING", "SHIPPED"), "PROCESSING -> SHIPPED is valid");
  assert(isValidTransition("PROCESSING", "CANCELLED"), "PROCESSING -> CANCELLED is valid");
  assert(!isValidTransition("PROCESSING", "PENDING"), "PROCESSING -> PENDING is rejected (backward)");
  assert(!isValidTransition("PROCESSING", "DELIVERED"), "PROCESSING -> DELIVERED is rejected");
  console.log("  ✅ PASS: 2. PROCESSING transition rules");

  // 3. SHIPPED Allowed & Rejected Transitions
  assert(isValidTransition("SHIPPED", "DELIVERED"), "SHIPPED -> DELIVERED is valid");
  assert(isValidTransition("SHIPPED", "RETURNED"), "SHIPPED -> RETURNED is valid");
  assert(isValidTransition("SHIPPED", "CANCELLED"), "SHIPPED -> CANCELLED is valid");
  assert(!isValidTransition("SHIPPED", "HOLD_APPLIED"), "SHIPPED -> HOLD_APPLIED is rejected");
  assert(!isValidTransition("SHIPPED", "PROCESSING"), "SHIPPED -> PROCESSING is rejected");
  console.log("  ✅ PASS: 3. SHIPPED transition rules");

  // 4. DELIVERED Allowed & Rejected Transitions
  assert(isValidTransition("DELIVERED", "CLOSED"), "DELIVERED -> CLOSED is valid");
  assert(isValidTransition("DELIVERED", "RETURNED"), "DELIVERED -> RETURNED is valid");
  assert(isValidTransition("DELIVERED", "REFUNDED"), "DELIVERED -> REFUNDED is valid");
  assert(!isValidTransition("DELIVERED", "CANCELLED"), "DELIVERED -> CANCELLED is rejected");
  assert(!isValidTransition("DELIVERED", "PROCESSING"), "DELIVERED -> PROCESSING is rejected");
  console.log("  ✅ PASS: 4. DELIVERED transition rules");

  // 5. Terminal States (CANCELLED & CLOSED Have Zero Forward Transitions)
  assert.strictEqual(VALID_ORDER_TRANSITIONS.CANCELLED.length, 0, "CANCELLED has 0 allowed transitions");
  assert.strictEqual(VALID_ORDER_TRANSITIONS.CLOSED.length, 0, "CLOSED has 0 allowed transitions");
  assert(!isValidTransition("CANCELLED", "PROCESSING"), "CANCELLED -> PROCESSING is rejected");
  assert(!isValidTransition("CANCELLED", "PENDING"), "CANCELLED -> PENDING is rejected");
  assert(!isValidTransition("CLOSED", "SHIPPED"), "CLOSED -> SHIPPED is rejected");
  console.log("  ✅ PASS: 5. Terminal status immutability (CANCELLED & CLOSED)");

  // 6. humanizeOrderStatus() Business Label Mapping
  assert.strictEqual(humanizeOrderStatus("HOLD_APPLIED"), "Approved", "HOLD_APPLIED reads Approved");
  assert.strictEqual(humanizeOrderStatus("SHIPPED"), "In Transit", "SHIPPED reads In Transit");
  assert.strictEqual(humanizeOrderStatus("RETURNED"), "Delivery Failed", "RETURNED reads Delivery Failed");
  assert.strictEqual(humanizeOrderStatus("PENDING"), "Pending", "PENDING reads Pending");
  assert.strictEqual(humanizeOrderStatus("unknown_status"), "Unknown status", "Fallback humanizer works");
  console.log("  ✅ PASS: 6. humanizeOrderStatus() business labels");

  console.log("✅ ALL ORDER LIFECYCLE MATRIX REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runOrderLifecycleUnitTests();
  } catch (err) {
    console.error("❌ ORDER LIFECYCLE TEST FAILED:", err);
    process.exit(1);
  }
}
