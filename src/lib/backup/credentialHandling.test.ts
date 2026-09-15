import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Secondary source guards for credential handling in the backup system. The
 * primary guarantees are behavioural (offsite.test.ts scrubs SFTP passwords,
 * restoreCode.test.ts proves DTOs never carry code hashes/salts,
 * sanitizeError.test.ts covers connection-string redaction); these guards
 * catch structural regressions those tests cannot: re-introducing shell
 * execution or raw error text into the backup engine.
 */
export function runCredentialHandlingGuardTests() {
  console.log("=== BACKUP CREDENTIAL HANDLING SOURCE GUARDS ===");
  const libDir = __dirname;
  const libFiles = fs
    .readdirSync(libDir)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".testutil.ts"))
    .map((f) => ({ name: f, source: fs.readFileSync(path.join(libDir, f), "utf8") }));

  // 1. No shell execution anywhere in the backup engine (no pg_dump/psql command lines carrying credentials)
  {
    for (const f of libFiles) {
      assert.ok(!/from\s+["'](node:)?child_process["']/.test(f.source), `${f.name} must not import child_process`);
      // `exec` is also the SqlTx method name, so bare `exec(` is covered by the child_process import ban above.
      assert.ok(!/(?<![.\w])(execSync|spawn|spawnSync|execFile|execFileSync)\(/.test(f.source), `${f.name} must not execute shell commands`);
    }
    const restoreScript = fs.readFileSync(path.join(libDir, "..", "..", "..", "scripts", "db-restore.ts"), "utf8");
    assert.ok(!/child_process/.test(restoreScript), "db-restore.ts must not shell out");
    const actions = fs.readFileSync(path.join(libDir, "..", "..", "app", "actions", "admin", "backupActions.ts"), "utf8");
    assert.ok(!/child_process|spawn\(/.test(actions), "backupActions.ts must not spawn processes");
    console.log("  ✅ PASS: 1. backup engine never shells out (no credential-bearing command lines)");
  }

  // 2. Errors persisted or returned by the job/flow go through the sanitizer
  {
    for (const name of ["backupJob.ts", "restoreFlow.ts", "offsite.ts"]) {
      const source = libFiles.find((f) => f.name === name)!.source;
      assert.ok(source.includes("sanitizeRestoreErrorMessage"), `${name} must sanitize errors`);
      assert.ok(!/errorMessage:\s*(err|error)\.message/.test(source), `${name} must not persist raw err.message`);
      assert.ok(!/failureReason:\s*(err|error)\.message/.test(source), `${name} must not persist raw err.message`);
    }
    console.log("  ✅ PASS: 2. persisted backup/restore errors are sanitized");
  }

  // 3. The manifest type has no field that could hold a credential or row data
  {
    const manifest = libFiles.find((f) => f.name === "manifest.ts")!.source;
    const iface = manifest.slice(manifest.indexOf("export interface BackupManifest"), manifest.indexOf("export function isBackupManifest"));
    for (const forbidden of ["password", "url", "connection", "token", "secret", "rows:"]) {
      assert.ok(!new RegExp(`\\b${forbidden}`, "i").test(iface.replace(/\/\*\*[\s\S]*?\*\//g, "")), `BackupManifest must not declare a "${forbidden}" field`);
    }
    console.log("  ✅ PASS: 3. manifest schema cannot carry credentials or table rows");
  }

  console.log("  Backup credential handling guards: all tests passed.\n");
}

if (require.main === module) {
  runCredentialHandlingGuardTests();
}
