import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase A source-guard regression tests for the admin balance-addition flow:
 *
 *  1. RBAC — addWalletBalanceAction must gate on requireRole(["ADMIN","SUPER_ADMIN"]).
 *  2. Server-side idempotency — the action must route every credit through
 *     appendManualWalletCredit and forward the caller's `reference`, so a
 *     retried submission is a no-op replay rather than a second ledger row.
 *     The client's already-credited tally is UX only; financial integrity is
 *     enforced here, server-side.
 *  3. The append-only ledger architecture is preserved: no direct mutation of
 *     Wallet balance columns from this action.
 *
 * Static checks on the source text, matching the repo's established guard
 * pattern (see backupActions.test.ts) — exercising the action needs a live
 * admin session, which the regression suite does not have.
 */
export function runFinanceActionsGuardTests() {
  console.log("=== FINANCE ACTIONS (PHASE A) SOURCE-GUARD TESTS ===");

  const filePath = path.join(__dirname, "financeActions.ts");
  const source = fs.readFileSync(filePath, "utf8");

  const startIdx = source.indexOf("export async function addWalletBalanceAction(");
  assert.ok(startIdx !== -1, "addWalletBalanceAction must exist in financeActions.ts");
  const nextExportIdx = source.indexOf("\nexport async function ", startIdx + 1);
  const body = nextExportIdx === -1 ? source.slice(startIdx) : source.slice(startIdx, nextExportIdx);

  // 1. RBAC
  {
    assert.ok(
      /requireRole\(\s*\[\s*"ADMIN"\s*,\s*"SUPER_ADMIN"\s*\]\s*\)/.test(body),
      "addWalletBalanceAction must call requireRole([\"ADMIN\",\"SUPER_ADMIN\"]) before any write",
    );
    const guardIdx = body.indexOf("requireRole(");
    const writeIdx = body.indexOf("prisma.$transaction");
    assert.ok(guardIdx !== -1 && writeIdx !== -1 && guardIdx < writeIdx, "role check must precede the transaction");
    console.log("  ✅ PASS: 1. addWalletBalanceAction gated to ADMIN/SUPER_ADMIN before the write");
  }

  // 2. Idempotency plumbing
  {
    assert.ok(
      body.includes("appendManualWalletCredit("),
      "the credit must be appended via appendManualWalletCredit (server-side duplicate-credit protection)",
    );
    assert.ok(
      /appendManualWalletCredit\(\s*tx\s*,\s*\{[\s\S]*?reference:\s*input\.reference/.test(body),
      "the caller's reference (idempotency key) must be forwarded to the ledger append",
    );
    assert.ok(
      /input\.reference/.test(source.slice(0, startIdx)),
      "addWalletBalanceAction's input type must accept an optional reference",
    );
    console.log("  ✅ PASS: 2. credits route through appendManualWalletCredit with the reference forwarded");
  }

  // 3. Append-only ledger preserved
  {
    assert.ok(
      !/wallet\.update|wallet\.updateMany/.test(body),
      "the action must never mutate Wallet balance columns directly — the ledger is the source of truth",
    );
    assert.ok(
      /walletTransaction\.create|appendManualWalletCredit/.test(body),
      "credits are appended as WalletTransaction rows",
    );
    console.log("  ✅ PASS: 3. append-only ledger architecture unchanged (no direct Wallet column writes)");
  }

  console.log("  Finance actions guard: all tests passed.\n");
}

if (require.main === module) {
  runFinanceActionsGuardTests();
}
