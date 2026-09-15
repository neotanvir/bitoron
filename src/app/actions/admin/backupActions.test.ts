import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Secondary source guard: every exported server action in backupActions.ts
 * must call `await requireSuperAdmin()` as its FIRST statement inside the
 * try block, before reading arguments, the database or the filesystem.
 * Behavioural authorization tests (real ADMIN / RESELLER / CUSTOMER users
 * calling these actions against a local database) live in
 * scripts/integration/backupRecovery.integration.ts.
 */
export function runBackupActionsRbacGuardTests() {
  console.log("=== BACKUP ACTIONS RBAC SOURCE-GUARD TESTS ===");
  const source = fs.readFileSync(path.join(__dirname, "backupActions.ts"), "utf8");
  const names = Array.from(source.matchAll(/^export async function (\w+)\(/gm)).map((m) => m[1]);
  assert.ok(names.length >= 11, `expected at least 11 exported actions, found ${names.length}`);
  assert.ok(!/requireRole\(/.test(source), "actions must use the database-backed requireSuperAdmin, not requireRole");
  for (const name of names) {
    const start = source.indexOf(`export async function ${name}(`);
    const next = source.indexOf("\nexport async function ", start + 1);
    const body = next === -1 ? source.slice(start) : source.slice(start, next);
    const tryIdx = body.indexOf("try {");
    assert.ok(tryIdx > 0, `${name} must wrap its body in try/catch`);
    assert.ok(!/\bawait\b/.test(body.slice(0, tryIdx)), `${name} must not await anything before the authorization check`);
    assert.ok(
      body.slice(tryIdx + "try {".length).trimStart().startsWith("const actor = await requireSuperAdmin();"),
      `${name} must start with \`try { const actor = await requireSuperAdmin();\``,
    );
    console.log(`  ✅ PASS: ${name} is gated by requireSuperAdmin() first`);
  }
  console.log("✅ ALL BACKUP ACTIONS RBAC SOURCE-GUARD TESTS PASSED!\n");
}

if (require.main === module) {
  runBackupActionsRbacGuardTests();
}
