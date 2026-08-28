import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Source-guard regression test: every exported server action in
 * backupActions.ts must call requireRole(["SUPER_ADMIN"]) — not
 * requirePermission, not requireAuth alone, not a broader role list. This is
 * deliberately a static check on the source text rather than an invocation
 * test, because exercising these actions for real needs a live Better Auth
 * session + database, which this regression suite does not have; a static
 * guard still catches the actual risk this feature can't tolerate — someone
 * copy-pasting an action here later and forgetting the role check, or
 * loosening it to ["ADMIN","SUPER_ADMIN"] by habit (the pattern used
 * everywhere else in admin/) without noticing this file is special.
 *
 * Mirrors the emailTemplateActions.ts precedent this feature was modeled on.
 */
export function runBackupActionsRbacGuardTests() {
  console.log("=== BACKUP ACTIONS RBAC SOURCE-GUARD TESTS ===");

  const filePath = path.join(__dirname, "backupActions.ts");
  const source = fs.readFileSync(filePath, "utf8");

  // Split into per-export blocks so each function's own body is checked
  // independently, rather than the file merely containing the string once.
  const exportedFunctionNames = Array.from(source.matchAll(/^export async function (\w+)\(/gm)).map((m) => m[1]);

  assert.ok(exportedFunctionNames.length >= 9, `expected at least 9 exported actions, found ${exportedFunctionNames.length}`);
  console.log(`  Found ${exportedFunctionNames.length} exported actions: ${exportedFunctionNames.join(", ")}`);

  for (const name of exportedFunctionNames) {
    const startIdx = source.indexOf(`export async function ${name}(`);
    const nextExportIdx = source.indexOf("\nexport async function ", startIdx + 1);
    const body = nextExportIdx === -1 ? source.slice(startIdx) : source.slice(startIdx, nextExportIdx);

    assert.ok(
      /requireRole\(\s*\[\s*"SUPER_ADMIN"\s*\]\s*\)/.test(body),
      `${name} must call requireRole(["SUPER_ADMIN"]) exactly — found body:\n${body.slice(0, 200)}`,
    );
    // Guard against the easy mistake of writing the broader admin-tier list
    // used everywhere else in this codebase.
    assert.ok(
      !/requireRole\(\s*\[\s*"ADMIN"/.test(body),
      `${name} must not also accept plain ADMIN — this feature is SUPER_ADMIN-only`,
    );
    console.log(`  ✅ PASS: ${name} is gated to SUPER_ADMIN only`);
  }

  console.log("✅ ALL BACKUP ACTIONS RBAC SOURCE-GUARD TESTS PASSED!\n");
}

if (require.main === module) {
  runBackupActionsRbacGuardTests();
}
