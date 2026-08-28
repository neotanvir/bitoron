import assert from "node:assert";
import { sanitizeRestoreErrorMessage } from "./sanitizeError";

/**
 * Regression tests for the restore-failure sanitizer — guards against
 * reintroducing the password leak found during a scratch-DB rehearsal
 * (execSync's "Command failed: ..." error embeds the full shell command,
 * including the --dbname="postgresql://user:password@..." argument).
 */
export function runSanitizeErrorTests() {
  console.log("=== RESTORE ERROR SANITIZER TESTS ===");

  // 1. The exact real-world shape that leaked in the rehearsal
  {
    const raw =
      'Command failed: "C:\\Program Files\\PostgreSQL\\17\\bin\\pg_restore.exe" --dbname="postgresql://postgres:Sup3rSecret%40Pass@localhost:5432/bitoron" --clean --if-exists "dump.sql"';
    const clean = sanitizeRestoreErrorMessage(raw);
    assert.ok(!clean.includes("Sup3rSecret"), "password removed");
    assert.ok(clean.includes("postgres:****@localhost:5432/bitoron"), "host/port/db preserved for diagnostics");
    console.log("  ✅ PASS: 1. real execSync-shaped error is sanitized, structure preserved");
  }

  // 2. Production-shaped Supabase pooler URL (project ref and password below
  // are synthetic placeholders, not real values — never hardcode an actual
  // credential in a test fixture)
  {
    const raw = 'connect ECONNREFUSED postgresql://postgres.abc1234567xyz890defg:pl4ceh0lderPassw0rd@aws-1-ap-south-1.pooler.supabase.com:5432/postgres';
    const clean = sanitizeRestoreErrorMessage(raw);
    assert.ok(!clean.includes("pl4ceh0lderPassw0rd"), "production-shaped password removed");
    assert.ok(clean.includes("aws-1-ap-south-1.pooler.supabase.com"), "host preserved");
    console.log("  ✅ PASS: 2. production-shaped connection string is sanitized");
  }

  // 3. Accepts a real Error object, not just strings
  {
    const err = new Error('exec failed: --dbname="postgres://u:p@h:5432/d"');
    const clean = sanitizeRestoreErrorMessage(err);
    assert.ok(!clean.includes(":p@"), "password stripped from an Error instance's message");
    console.log("  ✅ PASS: 3. Error instances are handled, not just strings");
  }

  // 4. Non-Error, non-string values never throw and never leak
  {
    for (const val of [null, undefined, 42, { code: "ECONNREFUSED" }]) {
      const clean = sanitizeRestoreErrorMessage(val);
      assert.strictEqual(typeof clean, "string", `${JSON.stringify(val)} produces a string, not a throw`);
    }
    console.log("  ✅ PASS: 4. non-Error/non-string inputs never throw");
  }

  // 5. Messages with no credential in them pass through unchanged
  {
    const raw = "Restore completed but one or more post-restore health checks failed.";
    assert.strictEqual(sanitizeRestoreErrorMessage(raw), raw);
    console.log("  ✅ PASS: 5. credential-free messages pass through unchanged");
  }

  // 6. Multiple embedded credentials in one message are all sanitized
  {
    const raw = "first postgres://a:secret1@h1:5432/d1 then postgres://b:secret2@h2:5432/d2";
    const clean = sanitizeRestoreErrorMessage(raw);
    assert.ok(!clean.includes("secret1") && !clean.includes("secret2"), "every embedded credential is removed");
    console.log("  ✅ PASS: 6. multiple embedded credentials are all sanitized");
  }

  console.log("✅ ALL RESTORE ERROR SANITIZER TESTS PASSED!\n");
}

if (require.main === module) {
  runSanitizeErrorTests();
}
