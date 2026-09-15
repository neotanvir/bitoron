import assert from "node:assert";
import { databaseHostOf, resolveBackupDatabaseUrl, resolveRestoreDatabaseUrl } from "../src/lib/backup/sqlClient";

/**
 * Backup/restore connection resolution: environment only, no hardcoded
 * fallback (the production credential once committed here was rotated),
 * DIRECT_URL preferred, restores never through the transaction pooler, and
 * only the host name is ever persisted.
 */
export function runBackupConnectionStringTests() {
  console.log("=== BACKUP CONNECTION-STRING RESOLVER TESTS ===");

  {
    const url = resolveBackupDatabaseUrl({
      DIRECT_URL: "postgresql://user:pw@direct.example.com:5432/db",
      DATABASE_URL: "postgresql://user:pw@pooler.example.com:6543/db",
    });
    assert.strictEqual(url, "postgresql://user:pw@direct.example.com:5432/db");
    console.log("  ✅ PASS: 1. DIRECT_URL preferred over DATABASE_URL");
  }
  {
    assert.strictEqual(resolveBackupDatabaseUrl({ DATABASE_URL: "postgresql://user:pw@pooler.example.com:6543/db" }), "postgresql://user:pw@pooler.example.com:6543/db");
    console.log("  ✅ PASS: 2. DATABASE_URL fallback works for backups");
  }
  {
    let message = "";
    try {
      resolveBackupDatabaseUrl({});
    } catch (err) {
      message = err instanceof Error ? err.message : "";
    }
    assert.ok(message.includes("DIRECT_URL") && message.includes("DATABASE_URL"), "error names both variables");
    assert.ok(!message.includes("postgresql://"), "no connection string embedded in the error");
    console.log("  ✅ PASS: 3. missing environment fails with a clear, credential-free error");
  }
  {
    assert.strictEqual(resolveRestoreDatabaseUrl({ DATABASE_URL: "postgresql://u:p@pooler.example.com:6543/db" }), null, "restores never fall back to the pooler");
    assert.strictEqual(databaseHostOf("postgresql://user:secret@db.example.com:5432/postgres"), "db.example.com");
    assert.strictEqual(databaseHostOf("not a url"), "unknown");
    console.log("  ✅ PASS: 4. restore requires DIRECT_URL; only the host name is derived for storage");
  }
  console.log("✅ ALL BACKUP CONNECTION-STRING TESTS PASSED!\n");
}

if (require.main === module) {
  runBackupConnectionStringTests();
}
