import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase A source-guard regression tests for the /admin/resellers write
 * actions: every mutating action must gate on requireRole with the
 * ADMIN/SUPER_ADMIN tier (read actions may additionally allow MANAGER).
 * Static source check per exported action body, mirroring
 * backupActions.test.ts / financeActions.test.ts.
 */
export function runResellerAdminActionsGuardTests() {
  console.log("=== RESELLER ADMIN ACTIONS (PHASE A) RBAC SOURCE-GUARD TESTS ===");

  const filePath = path.join(__dirname, "resellerAdminActions.ts");
  const source = fs.readFileSync(filePath, "utf8");

  const writeActions = [
    "createAdminResellerAction",
    "updateAdminResellerAction",
    "ensureResellerWalletAction",
    "toggleResellerStatusAction",
  ];

  for (const name of writeActions) {
    const startIdx = source.indexOf(`export async function ${name}(`);
    assert.ok(startIdx !== -1, `${name} must exist in resellerAdminActions.ts`);
    const nextExportIdx = source.indexOf("\nexport ", startIdx + 1);
    const body = nextExportIdx === -1 ? source.slice(startIdx) : source.slice(startIdx, nextExportIdx);

    assert.ok(
      /requireRole\(\s*\[\s*"ADMIN"(?:\s*,\s*\w+)*\s*\]\s*\)|requireRole\(\s*\[[^\]]*"SUPER_ADMIN"[^\]]*\]\s*\)/.test(body),
      `${name} must call requireRole with the ADMIN/SUPER_ADMIN tier before any write`,
    );
    assert.ok(
      !/requireAuth\(\)/.test(body),
      `${name} must not rely on requireAuth alone — role membership is required`,
    );
    console.log(`  ✅ PASS: ${name} gated to the admin tier`);
  }

  // Wallet provisioning must stay keyed on the reseller relation, not just
  // userId — a legacy wallet keyed only by userId would otherwise collide on
  // Wallet.userId's unique constraint (historical init failure mode).
  {
    const ensureIdx = source.indexOf("async function ensureResellerWallet(");
    assert.ok(ensureIdx !== -1, "shared ensureResellerWallet helper must exist");
    const nextFnIdx = source.indexOf("\nexport ", ensureIdx + 1);
    const helperBody = source.slice(ensureIdx, nextFnIdx === -1 ? undefined : nextFnIdx);
    assert.ok(
      /where:\s*\{\s*resellerId\s*:/.test(helperBody),
      "ensureResellerWallet must look up the wallet by resellerId (Wallet.resellerId is the unique key it provisions)",
    );
    console.log("  ✅ PASS: ensureResellerWallet lookups stay keyed on resellerId");
  }

  console.log("  Reseller admin actions guard: all tests passed.\n");
}

if (require.main === module) {
  runResellerAdminActionsGuardTests();
}
