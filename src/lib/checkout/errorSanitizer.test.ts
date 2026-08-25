import assert from "node:assert";
import { sanitizeCheckoutError } from "./errorSanitizer";

class MockPrismaKnownRequestError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "PrismaClientKnownRequestError";
    this.code = code;
  }
}

/**
 * Unit regression tests for M13 Checkout Error Sanitization.
 */
export function runCheckoutErrorSanitizerTests() {
  console.log("=== M13 CHECKOUT ERROR SANITIZER TESTS ===");

  // 1. Stock Domain Error passes through verbatim
  {
    const err = new Error("Insufficient stock available for Premium Wireless Earbuds. Requested: 5.");
    const sanitized = sanitizeCheckoutError(err);
    assert.strictEqual(sanitized, err.message, "Stock domain validation message is preserved");
    console.log("  ✅ PASS: 1. Stock domain error preserved");
  }

  // 2. Coupon Domain Error passes through verbatim
  {
    const err = new Error("You have already redeemed this coupon the maximum allowed number of times.");
    const sanitized = sanitizeCheckoutError(err);
    assert.strictEqual(sanitized, err.message, "Coupon domain validation message is preserved");
    console.log("  ✅ PASS: 2. Coupon domain error preserved");
  }

  // 3. Payment Method Domain Error passes through verbatim
  {
    const err = new Error("Please select a valid payment method.");
    const sanitized = sanitizeCheckoutError(err);
    assert.strictEqual(sanitized, err.message, "Payment method domain validation message is preserved");
    console.log("  ✅ PASS: 3. Payment method domain error preserved");
  }

  // 4. MSP Domain Error passes through verbatim
  {
    const err = new Error("Reseller selling price (৳400) for 'Smart Watch' cannot be less than the minimum selling price floor (৳500).");
    const sanitized = sanitizeCheckoutError(err);
    assert.strictEqual(sanitized, err.message, "MSP domain validation message is preserved");
    console.log("  ✅ PASS: 4. MSP domain error preserved");
  }

  // 5. Address Validation Domain Error passes through verbatim
  {
    const err = new Error("Complete shipping address, district, and city/upazila are required.");
    const sanitized = sanitizeCheckoutError(err);
    assert.strictEqual(sanitized, err.message, "Address domain validation message is preserved");
    console.log("  ✅ PASS: 5. Address domain error preserved");
  }

  // 6. Prisma Foreign Key KnownRequestError (P2003) is sanitized
  {
    const prismaErr = new MockPrismaKnownRequestError(
      "Foreign key constraint failed on the field: (`shippingAddressId`)",
      "P2003",
    );
    const sanitized = sanitizeCheckoutError(prismaErr, "Order creation failed.");
    assert.strictEqual(
      sanitized,
      "Order creation failed.",
      "Raw Prisma P2003 foreign key constraint error is sanitized to fallback message",
    );
    assert.ok(!sanitized.includes("Prisma"), "No Prisma details leaked in sanitized output");
    console.log("  ✅ PASS: 6. Prisma P2003 foreign key error sanitized");
  }

  // 7. Prisma Connection Pool Timeout (P2024) returns user-friendly high-load message
  {
    const prismaErr = new MockPrismaKnownRequestError(
      "Timed out fetching a new connection from the connection pool",
      "P2024",
    );
    const sanitized = sanitizeCheckoutError(prismaErr);
    assert.strictEqual(
      sanitized,
      "Server is currently experiencing high load. Please try placing your order again in a moment.",
      "Prisma P2024 connection pool error returns clean high-load message",
    );
    console.log("  ✅ PASS: 7. Prisma P2024 connection pool error sanitized");
  }

  // 8. Generic Unhandled JS Exception without safe domain keywords is sanitized
  {
    const genericErr = new Error("TypeError: Cannot read properties of undefined (reading 'id')");
    const sanitized = sanitizeCheckoutError(genericErr, "Failed to place order. Please try again.");
    assert.strictEqual(
      sanitized,
      "Failed to place order. Please try again.",
      "Generic JS TypeError is sanitized to user-friendly fallback",
    );
    console.log("  ✅ PASS: 8. Generic unhandled exception sanitized");
  }

  console.log("✅ ALL CHECKOUT ERROR SANITIZER TESTS PASSED!\n");
}

if (require.main === module) {
  runCheckoutErrorSanitizerTests();
}
