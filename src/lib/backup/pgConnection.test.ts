import assert from "node:assert";
import { splitConnectionCredential } from "./pgConnection";

/**
 * Regression tests for the connection-string credential splitter — guards
 * against reintroducing a password into a child-process command-line
 * argument (pg_dump/psql invocations), where it's visible to other
 * processes on the same machine for as long as the command runs.
 */
export function runPgConnectionTests() {
  console.log("=== PG CONNECTION CREDENTIAL SPLITTER TESTS ===");

  // 1. Standard connection string: password extracted, URL left credential-free
  {
    const { credentialFreeUrl, password } = splitConnectionCredential(
      "postgresql://postgres:Sup3rSecret@localhost:5432/mydb",
    );
    assert.strictEqual(password, "Sup3rSecret");
    assert.ok(!credentialFreeUrl.includes("Sup3rSecret"), "password absent from the credential-free URL");
    assert.ok(credentialFreeUrl.includes("postgres@localhost:5432/mydb"), "user/host/port/db preserved");
    console.log("  ✅ PASS: 1. standard connection string splits cleanly");
  }

  // 2. URL-encoded special characters in the password are decoded for PGPASSWORD
  // (fake test-only password — never a real credential, even a low-severity local one)
  {
    const { password, credentialFreeUrl } = splitConnectionCredential(
      "postgresql://postgres:NotARealPassword%40Test@localhost:5432/postgres",
    );
    assert.strictEqual(password, "NotARealPassword@Test", "percent-encoded @ is decoded back to a literal @ for PGPASSWORD");
    assert.ok(!credentialFreeUrl.includes("NotARealPassword"), "no trace of the password, encoded or not, in the URL");
    console.log("  ✅ PASS: 2. URL-encoded special characters decoded correctly for PGPASSWORD");
  }

  // 3. Query params (e.g. Supabase's pgbouncer=true) survive the split unchanged
  {
    const { credentialFreeUrl } = splitConnectionCredential(
      "postgresql://postgres.abc123:pw@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true",
    );
    assert.ok(credentialFreeUrl.includes("pgbouncer=true"), "query string preserved");
    assert.ok(!credentialFreeUrl.includes(":pw@"), "password removed even with a query string present");
    console.log("  ✅ PASS: 3. query parameters survive the split, password still removed");
  }

  // 4. Production-shaped Supabase pooler URL (same shape as a real DATABASE_URL —
  // project ref and password below are synthetic placeholders, not real values;
  // never hardcode an actual credential in a test fixture)
  {
    const { credentialFreeUrl, password } = splitConnectionCredential(
      "postgresql://postgres.abc1234567xyz890defg:pl4ceh0lderPassw0rd@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true",
    );
    assert.strictEqual(password, "pl4ceh0lderPassw0rd");
    assert.ok(!credentialFreeUrl.includes("pl4ceh0lderPassw0rd"));
    assert.ok(credentialFreeUrl.includes("aws-1-ap-south-1.pooler.supabase.com"), "host preserved for diagnostics");
    console.log("  ✅ PASS: 4. production-shaped connection string splits correctly");
  }

  // 5. No password present (e.g. trust auth) — empty string, never throws
  {
    const { password, credentialFreeUrl } = splitConnectionCredential("postgresql://postgres@localhost:5432/postgres");
    assert.strictEqual(password, "");
    assert.ok(credentialFreeUrl.includes("postgres@localhost:5432/postgres"));
    console.log("  ✅ PASS: 5. connection string with no password handled without throwing");
  }

  // 6. Malformed input throws cleanly rather than silently returning something wrong
  {
    assert.throws(() => splitConnectionCredential("not a url"), "malformed input throws rather than producing a bad split");
    console.log("  ✅ PASS: 6. malformed connection string throws instead of failing silently");
  }

  console.log("✅ ALL PG CONNECTION CREDENTIAL SPLITTER TESTS PASSED!\n");
}

if (require.main === module) {
  runPgConnectionTests();
}
