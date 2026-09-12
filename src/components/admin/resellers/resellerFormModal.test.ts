import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase A source-guard regression tests for the reseller edit modal — the UI
 * that historically lost balance credits twice over:
 *
 *  1. Ordering (historical bug, fixed in 7e75ce3): the wallet credit must be
 *     sent BEFORE updateAdminResellerAction. The update action's
 *     revalidatePath("/admin/resellers") triggers a route refresh that
 *     cancels any later in-flight server action — the balance credit
 *     silently never happened when the order was reversed.
 *  2. Idempotency (Phase A): the credit must carry the stable `reference`
 *     key so a retry after a failed update is a server-side no-op replay.
 *     The modal's already-credited ref is UX bookkeeping only.
 *
 * Static source check — rendering this modal needs the full Next client
 * runtime; the guard protects the load-bearing sequencing, which is textual.
 */
export function runResellerFormModalGuardTests() {
  console.log("=== RESELLER FORM MODAL (PHASE A) SOURCE-GUARD TESTS ===");

  const filePath = path.join(process.cwd(), "src", "components", "admin", "resellers", "ResellerFormModal.tsx");
  const source = fs.readFileSync(filePath, "utf8");

  // 1. Credit precedes the reseller update
  {
    const creditCallIdx = source.indexOf("await addWalletBalanceAction(");
    const updateCallIdx = source.indexOf("await updateAdminResellerAction(");
    assert.ok(creditCallIdx !== -1, "the edit path must call addWalletBalanceAction");
    assert.ok(updateCallIdx !== -1, "the edit path must call updateAdminResellerAction");
    assert.ok(creditCallIdx < updateCallIdx, "the wallet credit MUST run before updateAdminResellerAction (revalidatePath cancellation)");
    console.log("  ✅ PASS: 1. wallet credit is sent before updateAdminResellerAction");
  }

  // 2. The credit carries the idempotency reference
  {
    assert.ok(
      /reference:\s*resellerAdjustmentReference\(/.test(source),
      "the credit call must pass resellerAdjustmentReference(...) — server-side retry dedupe",
    );
    assert.ok(
      source.includes("computeWalletCreditDelta("),
      "delta math must go through computeWalletCreditDelta (baseline + already-credited accounting)",
    );
    assert.ok(
      source.includes("will not credit it again"),
      "a failed update after a successful credit must tell the admin the increase was already applied",
    );
    console.log("  ✅ PASS: 2. credit carries a stable idempotency reference; retry note present");
  }

  console.log("  Reseller form modal guard: all tests passed.\n");
}

if (require.main === module) {
  runResellerFormModalGuardTests();
}
