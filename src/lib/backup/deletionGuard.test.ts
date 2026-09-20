import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { BackupPathError, isValidBackupId, removeBackupDirectory } from "./paths";

/**
 * Backup deletion safety. Nothing in the application may delete a backup
 * record, and nothing may delete legacy (pre-v1) backups or files: there is
 * no manual delete/remove action, and automatic retention (opt-in) only ever
 * prunes the local files of v1 backups while keeping their records.
 *
 * Behavioural checks where the rule lives in a function; source guards for
 * "this capability must not exist" properties a unit test cannot express.
 */
export function runBackupDeletionGuardTests() {
  console.log("=== BACKUP DELETION & LEGACY SAFETY GUARDS ===");
  const libDir = __dirname;
  const srcDir = path.join(libDir, "..", "..");
  const read = (...p: string[]) => fs.readFileSync(path.join(srcDir, ...p), "utf8");

  // 1. Legacy backup ids are never valid v1 ids, so no file operation can target them.
  {
    for (const legacyId of ["2026-09-14T15-09-01-484Z", "failed_1787938566620", "bitoron_prod_2026-08-28", "backup_index.json", "../x"]) {
      assert.strictEqual(isValidBackupId(legacyId), false, `legacy id ${legacyId} is not a v1 backup id`);
    }
    assert.strictEqual(isValidBackupId("bk_20260919T072049Z_e2c4f1b00178"), true);
    console.log("  ✅ PASS: 1. legacy backup ids are rejected by the v1 id validator");
  }

  // 2. The only file-deletion helper refuses legacy ids and leaves legacy files untouched.
  {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-legacy-guard-"));
    try {
      const legacyFiles = ["bitoron_prod_2026-09-14T15-09-01-484Z.json", "backup_index.json"];
      for (const f of legacyFiles) fs.writeFileSync(path.join(root, f), "legacy");
      fs.mkdirSync(path.join(root, "2026-09-14T15-09-01-484Z"));
      fs.writeFileSync(path.join(root, "2026-09-14T15-09-01-484Z", "data.json"), "legacy");
      for (const legacyId of ["2026-09-14T15-09-01-484Z", "backup_index.json", "bitoron_prod_2026-09-14T15-09-01-484Z.json"]) {
        assert.throws(() => removeBackupDirectory(root, legacyId), BackupPathError, `removal of ${legacyId} is refused`);
      }
      for (const f of legacyFiles) assert.ok(fs.existsSync(path.join(root, f)), `${f} still exists`);
      assert.ok(fs.existsSync(path.join(root, "2026-09-14T15-09-01-484Z", "data.json")), "legacy directory still exists");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
    console.log("  ✅ PASS: 2. removeBackupDirectory refuses legacy ids; legacy files remain");
  }

  // 3. No code path deletes BackupRecord rows (records are kept; retention only sets localDeletedAt).
  {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$|\.testutil\.ts$/.test(entry.name)) {
          const source = fs.readFileSync(full, "utf8");
          if (/backupRecord\s*\.\s*(delete|deleteMany)\s*\(/.test(source) || /DELETE\s+FROM\s+"?BackupRecord"?/i.test(source)) offenders.push(path.relative(srcDir, full));
        }
      }
    };
    walk(srcDir);
    assert.deepStrictEqual(offenders, [], "no application code deletes BackupRecord rows");
    console.log("  ✅ PASS: 3. no application code deletes BackupRecord rows");
  }

  // 4. No manual delete/remove capability: no server action, no Center control.
  {
    const actions = read("app", "actions", "admin", "backupActions.ts");
    const exported = [...actions.matchAll(/export\s+async\s+function\s+(\w+)/g)].map((m) => m[1]);
    assert.ok(exported.length >= 11, "backup actions found");
    assert.deepStrictEqual(exported.filter((n) => /delete|remove|purge|prune|destroy/i.test(n)), [], "no backup delete/remove server action");
    const center = read("components", "admin", "backup", "BackupRecoveryCenter.tsx");
    assert.ok(!/\b(Delete|Remove|Purge)\b/.test(center), "Backup Center renders no Delete/Remove/Purge control");
    assert.ok(!/handle(Delete|Remove|Purge)/.test(center), "Backup Center has no delete/remove handler");
    console.log("  ✅ PASS: 4. no manual delete/remove server action or Backup Center control");
  }

  // 5. Automatic retention: opt-in, scheduler-only, v1 records only, files only.
  {
    const job = fs.readFileSync(path.join(libDir, "backupJob.ts"), "utf8");
    assert.ok(/params\.runRetention && readBackupConfig\(deps\.env\)\.retentionEnabled/.test(job), "retention runs only when requested AND BACKUP_RETENTION_ENABLED");
    assert.ok(/where:\s*\{\s*formatVersion:\s*\{\s*not:\s*null\s*\},\s*localDeletedAt:\s*null\s*\}/.test(job), "retention considers only v1 (formatVersion) records");
    assert.ok(/\.filter\(\(r\) => isValidBackupId\(r\.timestampId\)\)/.test(job), "retention candidates must have v1 ids");
    assert.ok(/removeBackupDirectory\(deps\.root, item\.id\)/.test(job) && /data:\s*\{\s*localDeletedAt:/.test(job), "retention removes files and keeps the record");
    const actions = read("app", "actions", "admin", "backupActions.ts");
    assert.ok(/type: "MANUAL", createdBy: actor\.id, runRetention: false/.test(actions), "Backup Now never runs retention");
    const flow = fs.readFileSync(path.join(libDir, "restoreFlow.ts"), "utf8");
    assert.ok(/type: "PRE_RESTORE", createdBy: actorId, runRetention: false/.test(flow), "emergency backup never runs retention");
    console.log("  ✅ PASS: 5. retention is opt-in, scheduler-only, limited to v1 records and keeps every record");
  }

  console.log("  Backup deletion guards: all tests passed.\n");
}

if (require.main === module) {
  runBackupDeletionGuardTests();
}
