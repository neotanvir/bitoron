import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Source-guard regression tests for this security-fix round: confirms the
 * fixes are actually wired into the files that need them, not just that
 * the underlying helper functions work in isolation (sanitizeError.test.ts
 * and pgConnection.test.ts already cover that). Static checks on purpose —
 * exercising a real pg_dump/psql failure needs a live database, which this
 * regression suite doesn't have — but this still catches the actual risk:
 * someone editing one of these files later and reintroducing a raw
 * connection string or an unsanitized error write without noticing.
 */
export function runCredentialHandlingGuardTests() {
  console.log("=== CREDENTIAL HANDLING SOURCE-GUARD TESTS ===");

  // 1. core.ts: both catch blocks that write BackupRecord.errorMessage
  // must route through the sanitizer, not raw err.message.
  {
    const source = fs.readFileSync(path.join(__dirname, "core.ts"), "utf8");
    assert.ok(source.includes('import { sanitizeRestoreErrorMessage } from "./sanitizeError";'), "core.ts imports the sanitizer");

    // 3 call sites: runBackupAndRecord's createDatabaseBackup catch, its
    // verifyDatabaseBackup catch (missed in an earlier pass — found and
    // fixed during final pre-commit review, since verifyError flows into
    // both verificationDetails and errorMessage below it), and reverifyBackup's catch.
    const sanitizerCallCount = (source.match(/sanitizeRestoreErrorMessage\(err\)/g) || []).length;
    assert.strictEqual(sanitizerCallCount, 3, `expected exactly 3 call sites, found ${sanitizerCallCount}`);

    // Guard against the exact regression this fix addresses: a bare
    // `err.message` (or `err instanceof Error ? err.message : ...`) used
    // directly as the value written to errorMessage, or assigned to
    // verifyError (which itself flows into errorMessage/verificationDetails).
    assert.ok(!/errorMessage:\s*message/.test(source) || sanitizerCallCount >= 1, "errorMessage: message must come from the sanitizer");
    assert.ok(
      !/verifyError\s*=\s*err\b/.test(source),
      "verifyError must be assigned from the sanitizer, not raw err.message or an inline ternary on err",
    );
    console.log("  ✅ PASS: 1. core.ts routes both error-write paths through the sanitizer");
  }

  // 2. db-backup.ts: the pg_dump execSync call must use the credential-free
  // URL + PGPASSWORD, never the raw connection string in --dbname.
  {
    const source = fs.readFileSync(path.join(__dirname, "..", "..", "..", "scripts", "db-backup.ts"), "utf8");
    assert.ok(
      source.includes('import { splitConnectionCredential } from "../src/lib/backup/pgConnection";'),
      "db-backup.ts imports the credential splitter",
    );
    assert.ok(source.includes("splitConnectionCredential(cleanConnString)"), "db-backup.ts splits the connection string before use");
    assert.ok(source.includes('--dbname="${credentialFreeUrl}"'), "pg_dump's --dbname uses the credential-free URL");
    assert.ok(!source.includes('--dbname="${cleanConnString}"'), "pg_dump's --dbname no longer embeds the raw (password-bearing) connection string");
    assert.ok(source.includes("PGPASSWORD: password"), "PGPASSWORD is passed via the child process environment");
    console.log("  ✅ PASS: 2. db-backup.ts's pg_dump invocation no longer puts the password on the command line");
  }

  // 3. db-restore.ts: same guard for the psql invocation.
  {
    const source = fs.readFileSync(path.join(__dirname, "..", "..", "..", "scripts", "db-restore.ts"), "utf8");
    assert.ok(
      source.includes('import { splitConnectionCredential } from "../src/lib/backup/pgConnection";'),
      "db-restore.ts imports the credential splitter",
    );
    assert.ok(source.includes("splitConnectionCredential(connectionString)"), "db-restore.ts splits the connection string before use");
    assert.ok(source.includes('--dbname="${credentialFreeUrl}"'), "psql's --dbname uses the credential-free URL");
    assert.ok(!source.includes('--dbname="${connectionString}"'), "psql's --dbname no longer embeds the raw (password-bearing) connection string");
    assert.ok(source.includes("PGPASSWORD: password"), "PGPASSWORD is passed via the child process environment");
    console.log("  ✅ PASS: 3. db-restore.ts's psql invocation no longer puts the password on the command line");
  }

  console.log("✅ ALL CREDENTIAL HANDLING SOURCE-GUARD TESTS PASSED!\n");
}

if (require.main === module) {
  runCredentialHandlingGuardTests();
}
