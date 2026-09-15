import assert from "node:assert";
import { readBackupConfig, restoreConfigurationBlockers } from "./config";
import { resolveHealthCheckBaseUrl } from "./healthChecks";
import { isAuthorizedCronRequest } from "./scheduler";

/** Scheduler endpoint authorization and safe-by-default configuration. */
export function runBackupSchedulerConfigTests() {
  console.log("=== BACKUP SCHEDULER & CONFIGURATION TESTS ===");

  // 1. Cron bearer token
  {
    const secret = "s".repeat(40);
    assert.strictEqual(isAuthorizedCronRequest(`Bearer ${secret}`, secret), true);
    assert.strictEqual(isAuthorizedCronRequest(`Bearer ${secret}x`, secret), false);
    assert.strictEqual(isAuthorizedCronRequest(secret, secret), false, "scheme required");
    assert.strictEqual(isAuthorizedCronRequest(null, secret), false);
    assert.strictEqual(isAuthorizedCronRequest(`Bearer ${secret}`, null), false, "no secret configured → always denied");
    assert.strictEqual(readBackupConfig({ BACKUP_CRON_SECRET: "short" }).cronSecret, null, "short secrets disable the endpoint");
    console.log("  ✅ PASS: 1. scheduler endpoints require a strong bearer secret");
  }

  // 2. Safe defaults: restore and trial disabled unless explicitly enabled
  {
    const c = readBackupConfig({});
    assert.strictEqual(c.restoreEnabled, false);
    assert.strictEqual(c.trialEnabled, false);
    assert.strictEqual(c.trialOnSchedule, false);
    assert.strictEqual(c.retentionEnabled, false, "automatic retention is disabled unless explicitly enabled");
    assert.strictEqual(readBackupConfig({ BACKUP_RETENTION_ENABLED: "false" }).retentionEnabled, false);
    assert.strictEqual(readBackupConfig({ BACKUP_RETENTION_ENABLED: "yes" }).retentionEnabled, false, "only the exact value \"true\" enables retention");
    assert.strictEqual(readBackupConfig({ BACKUP_RETENTION_ENABLED: "true" }).retentionEnabled, true);
    assert.strictEqual(readBackupConfig({ BACKUP_RESTORE_ENABLED: "TRUE" }).restoreEnabled, false, "only the exact value \"true\" enables restore");
    const blockers = restoreConfigurationBlockers(c);
    assert.ok(blockers.some((b) => b.includes("BACKUP_RESTORE_ENABLED")));
    assert.ok(blockers.some((b) => b.includes("DIRECT_URL")));
    assert.ok(blockers.some((b) => b.includes("RESTORE_HEALTH_CHECK_BASE_URL")));
    console.log("  ✅ PASS: 2. restore, trial and automatic retention are disabled by default; restore blocked without required configuration");
  }

  // 3. Health-check base URL must be explicit (no localhost fallback)
  {
    assert.strictEqual(resolveHealthCheckBaseUrl({}), null);
    assert.strictEqual(resolveHealthCheckBaseUrl({ RESTORE_HEALTH_CHECK_BASE_URL: "ftp://x" }), null);
    assert.strictEqual(resolveHealthCheckBaseUrl({ RESTORE_HEALTH_CHECK_BASE_URL: "https://bitoron.bd/some/path" }), "https://bitoron.bd");
    const ready = restoreConfigurationBlockers(
      readBackupConfig({ BACKUP_RESTORE_ENABLED: "true", DIRECT_URL: "postgresql://x", RESTORE_HEALTH_CHECK_BASE_URL: "https://bitoron.bd", BETTER_AUTH_SECRET: "x".repeat(32) }),
    );
    assert.deepStrictEqual(ready, []);
    console.log("  ✅ PASS: 3. health checks require an explicit base URL; fully configured restore has no config blockers");
  }

  console.log("  Backup scheduler & configuration: all tests passed.\n");
}

if (require.main === module) {
  runBackupSchedulerConfigTests();
}
