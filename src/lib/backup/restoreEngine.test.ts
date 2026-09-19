import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

/**
 * Source guard for restore timestamps. The behavioural proof lives in the
 * integration suite (G12b: a committed restore whose swap takes >1.5 s must
 * record restoreCommittedAt after that delay); this guard catches a
 * regression without a database.
 *
 * The commit marker is written inside the restore transaction, where
 * PostgreSQL's now() is frozen at the transaction START — it would date the
 * commit before the minutes-long load and swap. It must use clock_timestamp().
 */
export function runRestoreTimestampGuardTests() {
  console.log("=== RESTORE TIMESTAMP SOURCE GUARDS ===");
  const source = fs.readFileSync(path.join(__dirname, "restoreEngine.ts"), "utf8");

  const marker = source.match(/UPDATE[^`]*"RestoreRequest"[^`]*"restoreCommittedAt"[^`]*`/);
  assert.ok(marker, "restoreEngine.ts writes the restoreCommittedAt commit marker");
  const sql = marker[0];
  assert.ok(/"restoreCommittedAt"\s*=\s*clock_timestamp\(\)/.test(sql), "restoreCommittedAt uses clock_timestamp()");
  assert.ok(/"updatedAt"\s*=\s*clock_timestamp\(\)/.test(sql), "commit-marker updatedAt uses clock_timestamp()");
  assert.ok(!/\bnow\(\)/.test(sql), "commit marker never uses transaction-start now()");
  console.log("  ✅ PASS: 1. commit marker records the actual completion time (clock_timestamp), not transaction start");

  // restoreStartedAt semantics are unchanged: startedAt is set once, from the application clock, at claim time.
  const flow = fs.readFileSync(path.join(__dirname, "restoreFlow.ts"), "utf8");
  // Value assignments only — `startedAt: { not: null }` query filters are reads.
  const startedWrites = flow.match(/startedAt:(?!\s*\{)\s*[^,}]+/g) ?? [];
  assert.deepStrictEqual(startedWrites, ["startedAt: now"], "startedAt is written only at claim, from the app clock");
  assert.ok(!/"startedAt"/.test(source), "the restore engine never rewrites startedAt");
  console.log("  ✅ PASS: 2. startedAt still set only at execution claim");

  console.log("  Restore timestamp guards: all tests passed.\n");
}

if (require.main === module) {
  runRestoreTimestampGuardTests();
}
