import assert from "node:assert";
import { resolveBackupConnectionString } from "./db-backup";

/**
 * Regression tests for the backup connection-string resolver (credential
 * scrub, 2026-08-28): backups must resolve their connection from environment
 * configuration only and fail safely — with a clear, credential-free error —
 * when nothing is configured. Guards against reintroducing the hardcoded
 * production credential removed from this script (exposed via commit 9210d31).
 */
export function runBackupConnectionStringTests() {
  console.log("=== BACKUP CONNECTION-STRING RESOLVER TESTS ===");

  // 1. DIRECT_URL takes precedence
  {
    const url = resolveBackupConnectionString({
      DIRECT_URL: "postgresql://user:pw@direct.example.com:5432/db",
      DATABASE_URL: "postgresql://user:pw@pooler.example.com:6543/db",
    });
    assert.strictEqual(url, "postgresql://user:pw@direct.example.com:5432/db");
    console.log("  ✅ PASS: 1. DIRECT_URL preferred over DATABASE_URL");
  }

  // 2. DATABASE_URL is used when DIRECT_URL is absent
  {
    const url = resolveBackupConnectionString({
      DATABASE_URL: "postgresql://user:pw@pooler.example.com:6543/db",
    });
    assert.strictEqual(url, "postgresql://user:pw@pooler.example.com:6543/db");
    console.log("  ✅ PASS: 2. DATABASE_URL fallback works");
  }

  // 3. Missing both — fails safely with a clear error
  {
    assert.throws(
      () => resolveBackupConnectionString({}),
      (err: unknown) => {
        assert.ok(err instanceof Error, "throws an Error");
        assert.ok(err.message.includes("DIRECT_URL"), "error names the missing variable");
        assert.ok(err.message.includes("DATABASE_URL"), "error names the fallback variable");
        return true;
      },
    );
    console.log("  ✅ PASS: 3. missing environment fails with a clear error");
  }

  // 4. The error message (and resolver) must never contain a credential
  {
    let message = "";
    try {
      resolveBackupConnectionString({});
    } catch (err) {
      message = err instanceof Error ? err.message : "";
    }
    assert.ok(!message.includes("postgresql://"), "no connection string embedded in the error");
    console.log("  ✅ PASS: 4. failure path carries no embedded credential");
  }

  console.log("✅ ALL BACKUP CONNECTION-STRING TESTS PASSED!\n");
}

if (require.main === module) {
  runBackupConnectionStringTests();
}
