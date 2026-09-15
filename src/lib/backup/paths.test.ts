import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  BackupPathError,
  MANIFEST_FILENAME,
  artifactFileName,
  assertBackupId,
  atomicWriteFileSync,
  backupDirPath,
  generateBackupId,
  removeBackupDirectory,
  resolveBackupRoot,
  resolveInside,
} from "./paths";

/** Behavioural filesystem-confinement tests for the backup system. */
export function runBackupPathTests() {
  console.log("=== BACKUP FILESYSTEM CONFINEMENT TESTS ===");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-paths-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-outside-"));
  try {
    // 1. Backup ids: generated ids are valid and collision-resistant; unsafe ids rejected
    {
      const ids = new Set(Array.from({ length: 200 }, () => generateBackupId(new Date("2026-09-15T10:00:00Z"))));
      assert.strictEqual(ids.size, 200, "same-second ids must still be unique");
      for (const id of ids) assert.strictEqual(assertBackupId(id), id);
      for (const bad of ["../x", "bk_20260915T100000Z_zzzzzzzzzzzz", "bk_20260915T100000Z_1a2b3c4d5e6f/..", "C:\\x", ""]) {
        assert.throws(() => assertBackupId(bad), BackupPathError);
      }
      console.log("  ✅ PASS: 1. backup ids are unique and strictly validated");
    }

    // 2. Traversal and absolute segments are rejected
    {
      for (const seg of ["..", ".", "../escape", "a/b", "a\\b", path.resolve(outside), "x\0y"]) {
        assert.throws(() => resolveInside(root, seg), BackupPathError, `segment ${JSON.stringify(seg)} must be rejected`);
      }
      const ok = resolveInside(root, "restore_log.jsonl");
      assert.ok(ok.startsWith(path.resolve(root)));
      console.log("  ✅ PASS: 2. traversal and absolute path segments are rejected");
    }

    // 3. Symlinked backup directory cannot be used to escape the root
    {
      const id = generateBackupId();
      let symlinkCreated = false;
      try {
        fs.symlinkSync(outside, path.join(root, id), "junction");
        symlinkCreated = true;
      } catch {
        symlinkCreated = false;
      }
      if (symlinkCreated) {
        assert.throws(() => backupDirPath(root, id), BackupPathError);
        fs.rmSync(path.join(root, id), { force: true, recursive: false });
        console.log("  ✅ PASS: 3. symlink/junction inside the backup root is refused");
      } else {
        console.log("  ⚠️  SKIP: 3. symlink creation not permitted on this machine (confinement still enforced lexically)");
      }
    }

    // 4. Backup root inside public/ is refused
    {
      assert.throws(() => resolveBackupRoot(path.join(process.cwd(), "public", "backups")), BackupPathError);
      console.log("  ✅ PASS: 4. backup storage under the public web root is refused");
    }

    // 5. Atomic write replaces content and leaves no temp files
    {
      const target = path.join(root, "atomic.json");
      atomicWriteFileSync(target, "one");
      atomicWriteFileSync(target, "two");
      assert.strictEqual(fs.readFileSync(target, "utf8"), "two");
      assert.deepStrictEqual(fs.readdirSync(root).filter((n) => n.includes(".tmp-")), []);
      console.log("  ✅ PASS: 5. atomic writes replace content without leftovers");
    }

    // 6. Retention deletion only removes pipeline files and refuses foreign files
    {
      const id = generateBackupId();
      const dir = path.join(root, id);
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, artifactFileName(id)), "x");
      fs.writeFileSync(path.join(dir, MANIFEST_FILENAME), "{}");
      fs.writeFileSync(path.join(dir, "operator-notes.txt"), "do not delete");
      assert.throws(() => removeBackupDirectory(root, id), BackupPathError);
      assert.ok(fs.existsSync(path.join(dir, "operator-notes.txt")), "foreign file must survive");
      fs.unlinkSync(path.join(dir, "operator-notes.txt"));
      removeBackupDirectory(root, id);
      assert.ok(!fs.existsSync(dir));
      assert.throws(() => removeBackupDirectory(root, "../../etc"), BackupPathError);
      console.log("  ✅ PASS: 6. retention deletion is confined to v1 pipeline files");
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
  console.log("  Backup filesystem confinement: all tests passed.\n");
}

if (require.main === module) {
  runBackupPathTests();
}
