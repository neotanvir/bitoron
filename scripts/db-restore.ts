import { prisma } from "../src/lib/prisma";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { assertRequestReadyForExecution } from "../src/lib/backup/restoreFlow";
import { runBackupAndRecord } from "../src/lib/backup/core";
import { readBackupIndex, readBackupMetadata, resolveBackupDir } from "../src/lib/backup/index";
import { appendRestoreLogEntry } from "../src/lib/backup/restoreLog";
import { sanitizeRestoreErrorMessage } from "../src/lib/backup/sanitizeError";
import { splitConnectionCredential } from "../src/lib/backup/pgConnection";

/**
 * Restore executor. MUST be spawned as a separate, detached process — never
 * awaited inline inside a Next.js server action. A full pg_restore can run
 * long enough to exceed a normal HTTP request/serverless-function timeout,
 * and killing the request must never kill an in-progress restore (that would
 * leave the database in an unknown, possibly half-restored state with no
 * process left to report it). See backupActions.ts's beginRestoreAction,
 * which spawns this with `detached: true` + `.unref()` and returns
 * immediately — the UI polls RestoreRequest.status, updated by this script
 * as it progresses.
 *
 * Every stage transition is written to BOTH the RestoreRequest row (for the
 * UI) and restore_log.jsonl (the canonical, restore-survives-this record —
 * see restoreLog.ts's header for why AuditLog alone can't be trusted for
 * this). If this process dies between stages without reaching a terminal
 * status, the request is left in whatever non-terminal status it was in;
 * backupActions.ts's status-check treats any request whose process is no
 * longer running but isn't COMPLETED/FAILED/ABORTED as
 * UNKNOWN_RECOVERY_REQUIRED — never inferred as success.
 *
 * SAFETY: targets DIRECT_URL (session-mode :5432) for pg_restore, never
 * DATABASE_URL's pgbouncer transaction pooler — pg_restore's multi-statement
 * sessions are unreliable over transaction pooling (see the "prepared
 * statement does not exist" failure already hit once in this project with
 * `prisma migrate diff` against the pooled connection).
 */

interface HealthCheckResult {
  check: string;
  status: "PASS" | "FAIL";
  details: string;
}

async function updateStatus(requestId: string, status: string, extra: Record<string, unknown> = {}) {
  await prisma.restoreRequest.update({
    where: { id: requestId },
    data: { status: status as never, ...extra },
  });
}

/**
 * scripts/db-backup.ts runs plain `pg_dump --file=X.sql` (no
 * `--format=custom`) — a plain-text SQL dump, which `pg_restore` cannot
 * read ("input file appears to be a text format dump. Please use psql.",
 * confirmed by actually running it during a scratch-DB rehearsal). psql is
 * the correct tool for this dump format; pg_restore is for custom/directory/
 * tar format dumps, which this project doesn't produce. Backup format is
 * intentionally unchanged — this only fixes which tool reads it.
 */
function resolvePsqlBinary(): string {
  const candidates = [
    `"C:\\Program Files\\PostgreSQL\\17\\bin\\psql.exe"`,
    `"C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe"`,
    `"C:\\Program Files\\PostgreSQL\\15\\bin\\psql.exe"`,
    `psql`,
  ];
  for (const candidate of candidates) {
    try {
      const bin = candidate.replace(/^"|"$/g, "");
      if (bin === "psql" || fs.existsSync(bin)) return candidate;
    } catch {
      // try next
    }
  }
  throw new Error("psql binary not found — capability probe failed. Cannot restore without it.");
}

function resolveRestoreConnectionString(): string {
  const url = (process.env.DIRECT_URL || "").trim();
  if (!url) {
    throw new Error(
      "DIRECT_URL is not set. Restore must never target the pgbouncer transaction pooler " +
        "(DATABASE_URL) — set DIRECT_URL (session-mode :5432) before restoring.",
    );
  }
  return url;
}

/**
 * A successful restore replaces the entire database — including the
 * RestoreRequest row driving this very execution, and the BackupRecord row
 * for the emergency backup just taken, if the backup being restored to
 * predates either of them (the normal case for a real-world restore: you
 * always create the request, and take the emergency backup, after whatever
 * you're restoring to). Found via a scratch-DB rehearsal that actually
 * completed a restore for the first time — every prior rehearsal failed
 * before reaching this point, so this never surfaced until the restore
 * itself finally worked.
 *
 * This isn't a bug in Postgres or in the restore command — it's a
 * consequence of the Center's own tables being a rebuildable *cache* over
 * the file-based source of truth (backup_index.json, per-backup metadata
 * files, restore_log.jsonl — see index.ts / restoreLog.ts headers), which
 * is exactly what makes this recoverable: nothing here is guessed, it's
 * read back from those files.
 *
 * Called once, immediately after the restore SQL succeeds and before any
 * other write to RestoreRequest/BackupRecord is attempted. Upserts by the
 * *original* ids so anything already polling this requestId (the UI) or
 * referencing this emergency backupId keeps working without interruption.
 */
async function reconcileAfterDatabaseReplacement(params: {
  requestId: string;
  backupId: string;
  requestedBy: string;
  emergencyBackupId: string;
  emergencyBackupTimestampId: string;
  customBackupDir?: string;
}): Promise<{ requestRecreated: boolean; emergencyBackupRecreated: boolean }> {
  const [existingRequest, existingEmergencyBackup] = await Promise.all([
    prisma.restoreRequest.findUnique({ where: { id: params.requestId } }),
    prisma.backupRecord.findUnique({ where: { id: params.emergencyBackupId } }),
  ]);

  let emergencyBackupRecreated = false;
  if (!existingEmergencyBackup) {
    // Read the emergency backup's own metadata back from disk — the file
    // survived the DB replacement untouched, so nothing here is guessed.
    const indexEntry = readBackupIndex(params.customBackupDir).find((e) => e.timestampId === params.emergencyBackupTimestampId);
    const metadata = indexEntry ? readBackupMetadata(indexEntry, params.customBackupDir) : null;
    await prisma.backupRecord.create({
      data: {
        id: params.emergencyBackupId,
        timestampId: params.emergencyBackupTimestampId,
        type: "PRE_RESTORE",
        status: "COMPLETED", // already passed verification before the restore was allowed to proceed
        gitCommit: metadata?.gitCommit,
        dbHost: metadata?.dbHost,
        projectRef: metadata?.projectRef,
        sqlBackupFile: metadata?.sqlBackupFile,
        compressedSqlBackupFile: metadata?.compressedSqlBackupFile,
        jsonBackupFile: metadata?.jsonBackupFile,
        metadataFile: metadata?.metadataFile,
        totalSizeKb: metadata?.totalSizeKb,
        rowCounts: metadata?.rowCounts,
        verifiedAt: new Date(),
        createdBy: params.requestedBy,
      },
    });
    emergencyBackupRecreated = true;
  }

  let requestRecreated = false;
  if (!existingRequest) {
    await prisma.restoreRequest.create({
      data: {
        id: params.requestId,
        backupId: params.backupId,
        requestedBy: params.requestedBy,
        status: "RESTORING", // immediately overwritten by the POST_CHECKS update that follows this call
        emergencyBackupId: params.emergencyBackupId,
        codeConsumedAt: new Date(), // reaching this point requires having passed CODE_VERIFIED already
      },
    });
    requestRecreated = true;
  }

  return { requestRecreated, emergencyBackupRecreated };
}

async function runHealthChecks(baseUrl: string, expectedRowCounts: Record<string, number>): Promise<HealthCheckResult[]> {
  const results: HealthCheckResult[] = [];

  // Row counts vs the restored backup's own metadata — inverse of the
  // backup-time comparison, catches a restore that silently applied partially.
  try {
    const liveCounts: Record<string, number> = {
      products: await prisma.product.count(),
      users: await prisma.user.count(),
      orders: await prisma.order.count(),
      categories: await prisma.category.count(),
    };
    const mismatches = Object.entries(expectedRowCounts)
      .filter(([table]) => table in liveCounts)
      .filter(([table, expected]) => liveCounts[table] !== expected)
      .map(([table, expected]) => `${table}: expected ${expected}, got ${liveCounts[table]}`);
    results.push({
      check: "Row counts match restored backup",
      status: mismatches.length === 0 ? "PASS" : "FAIL",
      details: mismatches.length === 0 ? "All spot-checked tables match." : mismatches.join("; "),
    });
  } catch (err) {
    results.push({ check: "Row counts match restored backup", status: "FAIL", details: String(err) });
  }

  const httpChecks: Array<{ name: string; path: string; expect: (status: number, body: string) => boolean }> = [
    { name: "/api/version reachable", path: "/api/version", expect: (s) => s === 200 },
    { name: "/api/auth/get-session non-500", path: "/api/auth/get-session", expect: (s) => s < 500 },
    { name: "Homepage 200", path: "/", expect: (s) => s === 200 },
    { name: "Admin login page 200", path: "/login", expect: (s) => s === 200 },
  ];

  for (const hc of httpChecks) {
    try {
      const res = await fetch(new URL(hc.path, baseUrl), { signal: AbortSignal.timeout(10_000) });
      const ok = hc.expect(res.status, "");
      results.push({ check: hc.name, status: ok ? "PASS" : "FAIL", details: `HTTP ${res.status}` });
    } catch (err) {
      results.push({ check: hc.name, status: "FAIL", details: err instanceof Error ? err.message : String(err) });
    }
  }

  return results;
}

/**
 * @param customBackupDir Overrides where backups are read from/written to —
 *   defaults to the real backups/ directory when omitted (correct for actual
 *   production use via beginRestoreAction, which never passes one). Exists
 *   so a rehearsal against a scratch database can point this at an isolated
 *   directory instead — a rehearsal run without this once wrote real files
 *   into the production backup archive by falling through to the default.
 */
export async function executeRestore(requestId: string, customBackupDir?: string) {
  // Everything — including the very first read of the request's own state —
  // is inside this one try/catch. A previous version validated readiness
  // before entering the try block: if that initial read failed (e.g. the
  // database was unreachable at that exact moment), the error propagated
  // uncaught, the RestoreRequest row was never updated, and no log entry was
  // written — a silent, untracked failure, found during a rehearsal drill.
  // requestedBy defaults to "unknown" because a failure this early may mean
  // we never learned it.
  let requestedBy = "unknown";
  try {
    const request = await assertRequestReadyForExecution(requestId);
    requestedBy = request.requestedBy;
    const backup = await prisma.backupRecord.findUnique({ where: { id: request.backupId } });
    if (!backup) throw new Error(`Target backup ${request.backupId} not found — aborting before touching anything.`);

    const logBase = { requestId, requestingSuperAdminId: requestedBy };

    // --- Stage: mandatory emergency backup ---------------------------------
    await updateStatus(requestId, "EMERGENCY_BACKUP_RUNNING", { startedAt: new Date() });
    appendRestoreLogEntry({ ...logBase, timestamp: new Date().toISOString(), event: "EMERGENCY_BACKUP_STARTED" }, customBackupDir);

    const emergency = await runBackupAndRecord({ type: "PRE_RESTORE", createdBy: requestedBy, customBackupDir });

    if (!emergency.success) {
      // Centralized sanitization: emergency.error can originate from a
      // pg_dump execSync failure inside core.ts, which — like pg_restore —
      // embeds the connection string (credentials included) in its error
      // message. Sanitized here, at the point this project writes it into
      // RestoreRequest.failureReason and the restore log, regardless of
      // which upstream step actually produced the raw message.
      const safeEmergencyError = sanitizeRestoreErrorMessage(emergency.error ?? "unknown error");
      await updateStatus(requestId, "FAILED", {
        failureReason: `Emergency backup failed: ${safeEmergencyError}. Restore was NOT attempted.`,
      });
      appendRestoreLogEntry(
        { ...logBase, timestamp: new Date().toISOString(), event: "EMERGENCY_BACKUP_FAILED", failureReason: safeEmergencyError },
        customBackupDir,
      );
      return; // HARD STOP — never proceed to restore without a verified emergency backup.
    }

    await prisma.restoreRequest.update({ where: { id: requestId }, data: { emergencyBackupId: emergency.backupRecordId! } });
    await updateStatus(requestId, "EMERGENCY_BACKUP_VERIFIED");
    appendRestoreLogEntry(
      {
        ...logBase,
        timestamp: new Date().toISOString(),
        event: "EMERGENCY_BACKUP_COMPLETED",
        emergencyBackupId: emergency.backupRecordId!,
        emergencyBackupTimestampId: emergency.timestampId!,
      },
      customBackupDir,
    );

    // --- Stage: restore ------------------------------------------------------
    await updateStatus(requestId, "RESTORING");
    appendRestoreLogEntry(
      {
        ...logBase,
        timestamp: new Date().toISOString(),
        event: "RESTORE_STARTED",
        selectedBackupId: backup.id,
        selectedBackupTimestampId: backup.timestampId,
        selectedBackupSha256: backup.sha256,
      },
      customBackupDir,
    );

    const backupDir = resolveBackupDir(customBackupDir);
    const indexEntry = readBackupIndex(customBackupDir).find((e) => e.timestampId === backup.timestampId);
    const dumpFile = indexEntry?.compressedSqlBackupFile || backup.compressedSqlBackupFile;
    if (!dumpFile) throw new Error("Selected backup has no SQL dump file — cannot pg_restore from a JSON-only snapshot.");

    const compressedPath = path.join(backupDir, dumpFile);
    const isGz = dumpFile.endsWith(".gz");
    const restorePath = isGz ? compressedPath.replace(/\.gz$/, "") : compressedPath;

    if (isGz) {
      const buf = zlib.gunzipSync(fs.readFileSync(compressedPath));
      fs.writeFileSync(restorePath, buf);
    }

    const psql = resolvePsqlBinary();
    const connectionString = resolveRestoreConnectionString();
    // Password goes through PGPASSWORD, never the command line — see
    // pgConnection.ts's header for why (visible to other processes on the
    // machine via tasklist/ps/Task Manager for as long as psql is running,
    // independent of whether it succeeds or fails).
    const { credentialFreeUrl, password } = splitConnectionCredential(connectionString);

    // No --clean/--if-exists/--no-owner/--no-privileges here — those are
    // pg_restore flags, not psql flags. The dump file already contains its
    // own DROP ... IF EXISTS statements (db-backup.ts runs pg_dump with
    // --clean --if-exists at dump time), so psql just executes the SQL as
    // written; there's nothing left to translate.
    execSync(`${psql} --dbname="${credentialFreeUrl}" --file="${restorePath}" --set ON_ERROR_STOP=1`, {
      stdio: "inherit",
      env: { ...process.env, PGPASSWORD: password },
    });

    // --- Reconciliation: the restore above may have just replaced this very
    // RestoreRequest row (and the emergency BackupRecord row) if the backup
    // just restored predates either — see reconcileAfterDatabaseReplacement's
    // own doc comment. Must run before any further write to either table.
    const reconciliation = await reconcileAfterDatabaseReplacement({
      requestId,
      backupId: backup.id,
      requestedBy,
      emergencyBackupId: emergency.backupRecordId!,
      emergencyBackupTimestampId: emergency.timestampId!,
      customBackupDir,
    });
    if (reconciliation.requestRecreated || reconciliation.emergencyBackupRecreated) {
      appendRestoreLogEntry(
        { ...logBase, timestamp: new Date().toISOString(), event: "DATABASE_REPLACEMENT_RECONCILED", details: reconciliation },
        customBackupDir,
      );
    }

    // --- Stage: post-restore health checks -----------------------------------
    await updateStatus(requestId, "POST_CHECKS");
    const baseUrl = process.env.RESTORE_HEALTH_CHECK_BASE_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";
    const healthResults = await runHealthChecks(baseUrl, backup.rowCounts as Record<string, number>);
    const allPassed = healthResults.every((r) => r.status === "PASS");

    appendRestoreLogEntry(
      { ...logBase, timestamp: new Date().toISOString(), event: "HEALTH_CHECK_RESULT", healthCheckResult: { results: healthResults, allPassed } },
      customBackupDir,
    );

    await prisma.restoreRequest.update({
      where: { id: requestId },
      data: {
        healthChecks: JSON.parse(JSON.stringify(healthResults)),
        status: allPassed ? "COMPLETED" : "FAILED",
        completedAt: new Date(),
        failureReason: allPassed ? null : "Restore completed but one or more post-restore health checks failed.",
      },
    });

    appendRestoreLogEntry(
      { ...logBase, timestamp: new Date().toISOString(), event: allPassed ? "RESTORE_COMPLETED" : "RESTORE_FAILED", healthCheckResult: { allPassed } },
      customBackupDir,
    );
  } catch (err) {
    // Centralized sanitization: this catch sees every failure in the
    // function — including a failed psql invocation, which (like the
    // pg_restore it replaced) embeds the connection string, credentials
    // included, in execSync's "Command failed: ..." error message. Every
    // write below goes through the same sanitizer, so no failure path can
    // bypass it.
    const message = sanitizeRestoreErrorMessage(err);
    // Uncertain outcome (e.g. psql threw mid-way through the dump, or the
    // very first state read above failed) — never report COMPLETED here.
    // Mark it explicitly as needing human review. The DB update and the
    // file log are independently guarded: a database that's unreachable
    // enough to have caused this failure may also be unreachable for the
    // status update, but the file log doesn't need the database at all, so
    // at least one record of what happened should always survive.
    try {
      await updateStatus(requestId, "UNKNOWN_RECOVERY_REQUIRED", { failureReason: message, completedAt: new Date() });
    } catch {
      // DB unreachable — nothing more can be done to the row itself.
    }
    try {
      appendRestoreLogEntry(
        { requestId, timestamp: new Date().toISOString(), event: "UNKNOWN_RECOVERY_REQUIRED", requestingSuperAdminId: requestedBy, failureReason: message },
        customBackupDir,
      );
    } catch {
      // Even the file write failed — nothing more can be done from here.
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  const requestId = process.argv[2];
  const customBackupDir = process.argv[3]; // optional — rehearsal/testing use only; omit in production
  if (!requestId) {
    console.error("Usage: tsx scripts/db-restore.ts <restoreRequestId> [customBackupDir]");
    process.exit(1);
  }
  executeRestore(requestId, customBackupDir).catch((err) => {
    console.error("[db-restore] Unhandled error:", err);
    process.exit(1);
  });
}
