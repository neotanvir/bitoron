import assert from "node:assert";
import { Prisma } from "@prisma/client";

/**
 * Pure helper function matching isIdempotencyKeyConflict from storefront/checkoutActions.ts.
 */
export function isIdempotencyKeyConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray((error.meta as { target?: unknown })?.target) &&
    ((error.meta as { target: string[] }).target as string[]).includes("idempotencyKey")
  );
}

/**
 * Unit regression tests for idempotency key conflict resolution helper.
 */
export function runIdempotencyUnitTests() {
  console.log("=== IDEMPOTENCY KEY CONFLICT REGRESSION TESTS ===");

  // 1. Valid Prisma P2002 Idempotency Key Conflict Error
  const p2002IdempotencyError = new Prisma.PrismaClientKnownRequestError(
    "Unique constraint failed on the fields: (`idempotencyKey`)",
    {
      code: "P2002",
      clientVersion: "6.19.3",
      meta: { target: ["idempotencyKey"] },
    },
  );
  assert.strictEqual(
    isIdempotencyKeyConflict(p2002IdempotencyError),
    true,
    "Prisma P2002 on idempotencyKey returns true",
  );
  console.log("  ✅ PASS: 1. Prisma P2002 idempotencyKey conflict detected");

  // 2. Prisma P2002 Error on Different Unique Field (e.g. email or phone)
  const p2002EmailError = new Prisma.PrismaClientKnownRequestError(
    "Unique constraint failed on the fields: (`email`)",
    {
      code: "P2002",
      clientVersion: "6.19.3",
      meta: { target: ["email"] },
    },
  );
  assert.strictEqual(
    isIdempotencyKeyConflict(p2002EmailError),
    false,
    "Prisma P2002 on email returns false",
  );
  console.log("  ✅ PASS: 2. Prisma P2002 on non-idempotencyKey field returns false");

  // 3. Other Prisma Errors (e.g. P2003 Foreign Key Violation)
  const p2003Error = new Prisma.PrismaClientKnownRequestError(
    "Foreign key constraint failed",
    {
      code: "P2003",
      clientVersion: "6.19.3",
      meta: { field_name: "userId" },
    },
  );
  assert.strictEqual(isIdempotencyKeyConflict(p2003Error), false, "Prisma P2003 error returns false");
  console.log("  ✅ PASS: 3. Unrelated Prisma error codes return false");

  // 4. Standard JavaScript Error
  const standardError = new Error("Network connection dropped");
  assert.strictEqual(isIdempotencyKeyConflict(standardError), false, "Standard Error returns false");
  console.log("  ✅ PASS: 4. Ordinary Error returns false");

  // 5. Null, Undefined, String, and Object Values
  assert.strictEqual(isIdempotencyKeyConflict(null), false, "null returns false");
  assert.strictEqual(isIdempotencyKeyConflict(undefined), false, "undefined returns false");
  assert.strictEqual(isIdempotencyKeyConflict("string_error"), false, "string returns false");
  assert.strictEqual(isIdempotencyKeyConflict({ code: "P2002" }), false, "Plain object returns false");
  console.log("  ✅ PASS: 5. Null, undefined, and non-Prisma objects return false");

  console.log("✅ ALL IDEMPOTENCY KEY CONFLICT REGRESSION TESTS PASSED!\n");
}

if (require.main === module) {
  try {
    runIdempotencyUnitTests();
  } catch (err) {
    console.error("❌ IDEMPOTENCY TEST FAILED:", err);
    process.exit(1);
  }
}
