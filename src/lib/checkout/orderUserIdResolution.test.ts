import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase A source-guard regression tests for the historical Prisma FK error
 * `Order_userId_fkey` (P2003).
 *
 * Root cause (reconstructed from git history, fixed across 0b1049e/a796e02/
 * b99f336): guest checkout once passed a `guest_<timestamp>` placeholder —
 * and before that a client-supplied id — as Order.userId. Order.userId is
 * NOT NULL with an FK to User(id), so every such insert failed with P2003.
 *
 * These guards pin the three invariants that keep every creation path on a
 * real, persisted User.id:
 *   1. No placeholder ids anywhere in the checkout action.
 *   2. The client input contract has no userId field — identity comes from
 *      the verified session (tryGetAuthenticatedUser), never the payload.
 *   3. The reseller order path uses the requireRole-authenticated identity.
 */
export function runOrderUserIdResolutionGuardTests() {
  console.log("=== ORDER userId RESOLUTION (PHASE A) SOURCE-GUARD TESTS ===");

  // 1 + 2: storefront checkout action
  {
    const checkoutPath = path.join(process.cwd(), "src", "app", "actions", "storefront", "checkoutActions.ts");
    const source = fs.readFileSync(checkoutPath, "utf8");

    assert.ok(
      !/guest_\$\{|=\s*`guest_/.test(source),
      "checkoutActions must never construct placeholder user ids (historical Order_userId_fkey cause) — " +
        "only the shared guest@bitoron.bd account row is legitimate",
    );
    assert.ok(
      source.includes("tryGetAuthenticatedUser()"),
      "identity must be resolved from the verified session via tryGetAuthenticatedUser()",
    );

    // The client input contract must not accept a userId field at all
    const interfaceMatch = source.match(/export interface StorefrontCheckoutInput \{([\s\S]*?)\n\}/);
    assert.ok(interfaceMatch, "StorefrontCheckoutInput interface must exist");
    assert.ok(
      !/\buserId\b/.test(interfaceMatch[1]),
      "StorefrontCheckoutInput must not expose userId — a client-supplied id could violate Order_userId_fkey or impersonate",
    );
    console.log("  ✅ PASS: storefront checkout resolves identity from the session; no placeholder or client-supplied userId");
  }

  // 3: reseller order path
  {
    const resellerPath = path.join(process.cwd(), "src", "app", "actions", "reseller", "orderActions.ts");
    const source = fs.readFileSync(resellerPath, "utf8");

    const createIdx = source.indexOf("export async function createResellerOrderAction(");
    assert.ok(createIdx !== -1, "createResellerOrderAction must exist");
    const nextExportIdx = source.indexOf("\nexport ", createIdx + 1);
    const body = nextExportIdx === -1 ? source.slice(createIdx) : source.slice(createIdx, nextExportIdx);

    assert.ok(
      /requireRole\(\s*\[\s*"RESELLER"\s*,\s*"ADMIN"\s*,\s*"SUPER_ADMIN"\s*\]\s*\)/.test(body),
      "reseller order creation must be gated to RESELLER/ADMIN/SUPER_ADMIN",
    );
    assert.ok(
      /userId:\s*user\.id/.test(body),
      "Order.userId must come from the requireRole-authenticated identity, not the payload",
    );
    console.log("  ✅ PASS: reseller order path maps Order.userId to the authenticated identity");
  }

  // 4: repository contract keeps userId required
  {
    const repoPath = path.join(process.cwd(), "src", "lib", "repositories", "prisma", "PrismaOrderRepository.ts");
    const source = fs.readFileSync(repoPath, "utf8");
    const inputMatch = source.match(/export interface CreateOrderInput \{([\s\S]*?)\n\}/);
    assert.ok(inputMatch, "CreateOrderInput interface must exist");
    assert.ok(
      /^\s*userId:\s*string;?\s*$/m.test(inputMatch[1]) || /\buserId:\s*string\b/.test(inputMatch[1]),
      "CreateOrderInput.userId must stay a required string — there is no guest placeholder anymore",
    );
    assert.ok(
      !/\buserId\??:\s*string \| null\b/.test(inputMatch[1]),
      "CreateOrderInput.userId must not become nullable",
    );
    console.log("  ✅ PASS: repository contract keeps Order.userId a required, non-nullable User.id");
  }

  console.log("  Order userId resolution guard: all tests passed.\n");
}

if (require.main === module) {
  runOrderUserIdResolutionGuardTests();
}
