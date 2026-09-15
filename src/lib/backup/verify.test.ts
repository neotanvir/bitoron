import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { isConsistentSnapshotChecks, verifyBackup } from "./verify";
import { statusAfterTrial, statusFromVerification } from "./backupJob";
import { backupRestoreBlockers } from "./restoreFlow";
import { writeSyntheticBackup } from "./syntheticDump.testutil";
import { MANIFEST_FILENAME, artifactFileName, generateBackupId } from "./paths";
import { lastTrialFailed, toBackupRecordDTO } from "./restoreDto";
import type { BackupRecord } from "@prisma/client";

/**
 * Behavioural tests for backup verification (no database). Every case builds
 * real files on disk and asserts the verifier's decision.
 */

function tmpRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "bitoron-verify-"));
}

function sha(p: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function failed(result: Awaited<ReturnType<typeof verifyBackup>>): string[] {
  return result.checks.filter((c) => c.status === "FAIL").map((c) => c.check);
}

export async function runBackupVerificationTests() {
  console.log("=== BACKUP VERIFICATION (BEHAVIOURAL) TESTS ===");
  const roots: string[] = [];
  const root = () => {
    const r = tmpRoot();
    roots.push(r);
    return r;
  };

  try {
    // 1. A complete synthetic dump is RECOVERABLE
    {
      const r = root();
      const id = generateBackupId();
      const { manifest } = await writeSyntheticBackup(r, id);
      const res = await verifyBackup({ root: r, backupId: id, expected: { sha256: manifest.artifact.sha256, artifactSizeBytes: manifest.artifact.sizeBytes } });
      assert.deepStrictEqual(failed(res), [], `unexpected failures: ${failed(res).join(", ")}`);
      assert.strictEqual(res.integrityVerified, true);
      assert.strictEqual(res.recoverable, true);
      console.log("  ✅ PASS: 1. complete application dump verifies as RECOVERABLE");

      // 1b. A failed trial restore demotes to VERIFIED — never RECOVERABLE — and re-verification cannot re-promote it.
      assert.strictEqual(statusAfterTrial(false), "VERIFIED", "failed trial restore → VERIFIED");
      assert.strictEqual(statusAfterTrial(true), "RESTORE_TESTED");
      assert.strictEqual(statusFromVerification(res, "VERIFIED", { lastTrialFailed: true }), "VERIFIED", "re-verify keeps a trial-failed backup VERIFIED");
      assert.strictEqual(statusFromVerification(res, "RESTORE_TESTED", { lastTrialFailed: true }), "VERIFIED", "a failed trial outranks an older RESTORE_TESTED");
      assert.strictEqual(statusFromVerification(res, "VERIFIED", { lastTrialFailed: false }), "RECOVERABLE");
      assert.strictEqual(lastTrialFailed({ ok: false, problems: ["x"] }), true);
      assert.strictEqual(lastTrialFailed({ ok: true }), false);
      assert.strictEqual(lastTrialFailed(null), false);
      const trialFailedRecord = {
        formatVersion: 1, status: statusAfterTrial(false), localDeletedAt: null, createdAt: new Date(), timestampId: id,
        restoreTestDetails: { ok: false, problems: ["x"] }, artifactFile: "a", manifestFile: "m",
      } as unknown as BackupRecord;
      const trialDto = toBackupRecordDTO(trialFailedRecord);
      assert.strictEqual(trialDto.recoverable, false, "trial-failed backup is not recoverable in the record view");
      assert.strictEqual(trialDto.trialFailed, true, "and is offered a retry trial");
      const trialBlockers = backupRestoreBlockers({ record: trialFailedRecord, manifest, liveMigrations: null, now: new Date(), maxAgeDays: 30 });
      assert.ok(trialBlockers.some((b) => b.includes("not RECOVERABLE")), "trial-failed backup can never be a restore target");
      console.log("  ✅ PASS: 1b. failed trial restore → VERIFIED (not RECOVERABLE), sticky across re-verify, blocked as restore target");
    }

    // 2. JSON-only legacy backup can never become recoverable
    {
      const r = root();
      fs.writeFileSync(path.join(r, "bitoron_prod_data_2026-09-14T15-09-03-000Z.json"), JSON.stringify({ users: [] }));
      fs.writeFileSync(path.join(r, "bitoron_prod_metadata_2026-09-14T15-09-03-000Z.json"), JSON.stringify({ jsonBackupFile: "x", sqlBackupFile: null }));
      const res = await verifyBackup({ root: r, backupId: "2026-09-14T15-09-03-000Z" });
      assert.strictEqual(res.recoverable, false);
      assert.strictEqual(res.integrityVerified, false);
      const legacyRecord = { formatVersion: null, status: "COMPLETED", timestampId: "2026-09-14T15-09-03-000Z", createdAt: new Date(), jsonBackupFile: "x" } as unknown as BackupRecord;
      const dto = toBackupRecordDTO(legacyRecord);
      assert.strictEqual(dto.recoverable, false, "legacy COMPLETED JSON-only record must not be recoverable");
      assert.strictEqual(dto.recoveryState, "LEGACY_NOT_RECOVERABLE");
      console.log("  ✅ PASS: 2. JSON-only / legacy backup is never recoverable (verifier and record view)");
    }

    // 3. Missing SQL artifact fails
    {
      const r = root();
      const id = generateBackupId();
      const { artifactPath } = await writeSyntheticBackup(r, id);
      fs.unlinkSync(artifactPath);
      const res = await verifyBackup({ root: r, backupId: id });
      assert.strictEqual(res.recoverable, false);
      assert.ok(failed(res).includes("integrity: SQL artifact"));
      console.log("  ✅ PASS: 3. missing SQL dump fails verification");
    }

    // 4. Wrong backup cannot be substituted (no fallback to another/latest backup)
    {
      const r = root();
      const good = generateBackupId(new Date("2026-09-15T10:00:00Z"));
      await writeSyntheticBackup(r, good);
      const missing = generateBackupId(new Date("2026-09-14T10:00:00Z"));
      const res = await verifyBackup({ root: r, backupId: missing });
      assert.strictEqual(res.recoverable, false, "a missing backup must not verify via another backup");
      assert.ok(failed(res).includes("integrity: backup directory"));

      // A manifest copied from another backup is rejected too.
      const victim = generateBackupId(new Date("2026-09-13T10:00:00Z"));
      await writeSyntheticBackup(r, victim);
      fs.copyFileSync(path.join(r, good, MANIFEST_FILENAME), path.join(r, victim, MANIFEST_FILENAME));
      const res2 = await verifyBackup({ root: r, backupId: victim });
      assert.strictEqual(res2.recoverable, false);
      assert.ok(failed(res2).includes("integrity: manifest identity"));
      console.log("  ✅ PASS: 4. wrong backup cannot be substituted (missing dir / foreign manifest)");
    }

    // 5. SHA-256 mismatch fails (artifact changed, or DB record disagrees)
    {
      const r = root();
      const id = generateBackupId();
      const { manifest } = await writeSyntheticBackup(r, id);
      const res = await verifyBackup({ root: r, backupId: id, expected: { sha256: "0".repeat(64), artifactSizeBytes: manifest.artifact.sizeBytes } });
      assert.strictEqual(res.recoverable, false);
      assert.ok(failed(res).includes("integrity: sha256"));

      const r2 = root();
      const id2 = generateBackupId();
      const { artifactPath } = await writeSyntheticBackup(r2, id2);
      const bytes = fs.readFileSync(artifactPath);
      bytes[bytes.length - 20] ^= 0xff; // same size, different content
      fs.writeFileSync(artifactPath, bytes);
      const res2 = await verifyBackup({ root: r2, backupId: id2 });
      assert.strictEqual(res2.recoverable, false);
      assert.ok(failed(res2).includes("integrity: sha256"));
      console.log("  ✅ PASS: 5. SHA-256 mismatch fails verification");
    }

    // 6. Corrupt / truncated gzip fails even when size and checksum were updated to match
    {
      const r = root();
      const id = generateBackupId();
      const { artifactPath, manifestPath } = await writeSyntheticBackup(r, id);
      const bytes = fs.readFileSync(artifactPath);
      fs.writeFileSync(artifactPath, bytes.subarray(0, Math.floor(bytes.length / 2)));
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      m.artifact.sizeBytes = fs.statSync(artifactPath).size;
      m.artifact.sha256 = sha(artifactPath);
      fs.writeFileSync(manifestPath, JSON.stringify(m));
      const res = await verifyBackup({ root: r, backupId: id });
      assert.strictEqual(res.recoverable, false);
      assert.strictEqual(res.integrityVerified, false);
      assert.ok(failed(res).includes("integrity: gzip + framing"));
      console.log("  ✅ PASS: 6. corrupt/truncated gzip fails verification");
    }

    // 7. Valid gzip without the dump footer (incomplete dump) fails
    {
      const r = root();
      const id = generateBackupId();
      const { artifactPath, manifestPath } = await writeSyntheticBackup(r, id);
      const text = zlib.gunzipSync(fs.readFileSync(artifactPath)).toString("utf8");
      const withoutFooter = text.split("\n").filter((l) => !l.startsWith("-- @bitoron dump-complete")).join("\n");
      fs.writeFileSync(artifactPath, zlib.gzipSync(withoutFooter));
      const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      m.artifact.sizeBytes = fs.statSync(artifactPath).size;
      m.artifact.sha256 = sha(artifactPath);
      fs.writeFileSync(manifestPath, JSON.stringify(m));
      const res = await verifyBackup({ root: r, backupId: id });
      assert.strictEqual(res.recoverable, false);
      assert.ok(failed(res).includes("integrity: gzip + framing"));
      console.log("  ✅ PASS: 7. dump without footer (incomplete) fails verification");
    }

    // 8. Invalid structure: table missing from artifact / row counts differ / required table absent
    {
      const r = root();
      const id = generateBackupId();
      await writeSyntheticBackup(r, id, { omitTableFromArtifact: "Wallet" });
      const res = await verifyBackup({ root: r, backupId: id });
      assert.strictEqual(res.integrityVerified, true, "integrity is intact");
      assert.strictEqual(res.recoverable, false, "but structure is not");
      assert.ok(failed(res).includes("structure: tables"));

      const id2 = generateBackupId();
      await writeSyntheticBackup(r, id2, { extraUserRowsInArtifact: 3 });
      const res2 = await verifyBackup({ root: r, backupId: id2 });
      assert.strictEqual(res2.recoverable, false);
      assert.ok(failed(res2).some((c) => c === "structure: table rows" || c === "structure: totals"));

      const id3 = generateBackupId();
      await writeSyntheticBackup(r, id3, { patchManifest: (m) => m.models.push("NotInDump") });
      const res3 = await verifyBackup({ root: r, backupId: id3 });
      assert.strictEqual(res3.recoverable, false);
      assert.ok(failed(res3).includes("structure: application tables"));
      // A faithful snapshot of an incomplete schema (e.g. emergency backup of a damaged DB) is consistent but not recoverable.
      assert.strictEqual(res3.snapshotConsistent, true, "only application completeness failed → consistent snapshot");
      assert.ok(isConsistentSnapshotChecks(res3.checks));
      assert.strictEqual(res.snapshotConsistent, false, "missing CREATE TABLE is not a consistent snapshot");
      assert.strictEqual(res2.snapshotConsistent, false, "row mismatch is not a consistent snapshot");
      assert.ok(!isConsistentSnapshotChecks(res2.checks));
      // Owner decision (2026-09-15): such a snapshot may pass the EMERGENCY gate but is never classified RECOVERABLE.
      assert.strictEqual(statusFromVerification(res3), "VERIFIED", "consistent-but-incomplete snapshot is stored as VERIFIED");
      assert.strictEqual(statusFromVerification(res3, "RESTORE_TESTED"), "VERIFIED", "and cannot keep a previous RESTORE_TESTED status");
      const blockers = backupRestoreBlockers({
        record: { formatVersion: 1, status: statusFromVerification(res3), localDeletedAt: null, createdAt: new Date() } as unknown as BackupRecord,
        manifest: res3.manifest,
        liveMigrations: null,
        now: new Date(),
        maxAgeDays: 30,
      });
      assert.ok(blockers.some((b) => b.includes("not RECOVERABLE")), "it can never be selected as a restore target");
      console.log("  ✅ PASS: 8. structurally invalid dumps are never RECOVERABLE; only-completeness failures are consistent snapshots");
    }

    // 9. Path traversal / invalid ids never reach the filesystem
    {
      const r = root();
      for (const bad of ["../etc", "bk_20260915T101500Z_1a2b3c4d5e6f/../../x", "..", "latest", ""]) {
        const res = await verifyBackup({ root: r, backupId: bad });
        assert.strictEqual(res.recoverable, false);
        assert.ok(failed(res).includes("integrity: backup id"), `id ${JSON.stringify(bad)} must be rejected before any file access`);
      }
      assert.ok(artifactFileName("bk_20260915T101500Z_1a2b3c4d5e6f").startsWith("bitoron_app_"));
      console.log("  ✅ PASS: 9. invalid/traversal backup ids are rejected before filesystem access");
    }
  } finally {
    for (const r of roots) fs.rmSync(r, { recursive: true, force: true });
  }
  console.log("  Backup verification: all tests passed.\n");
}

if (require.main === module) {
  runBackupVerificationTests().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
