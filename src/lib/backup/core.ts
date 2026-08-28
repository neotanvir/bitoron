import "server-only";
import path from "path";
import { prisma } from "@/lib/prisma";
import { createDatabaseBackup } from "../../../scripts/db-backup";
import { verifyDatabaseBackup } from "../../../scripts/db-verify-backup";
import { resolveBackupDir, sha256File, primaryIntegrityFile, type BackupIndexEntry } from "./index";
import { sanitizeRestoreErrorMessage } from "./sanitizeError";

/**
 * Thin wrapper around the existing, already-proven backup pipeline
 * (`scripts/db-backup.ts` / `scripts/db-verify-backup.ts`) that adds a
 * `BackupRecord` row so the Center's UI has something to query without
 * re-parsing files on every request. The files remain the source of truth —
 * see index.ts's header comment. This file intentionally does NOT
 * reimplement pg_dump/SFTP/verification logic; it only orchestrates and
 * records outcomes.
 */

export interface RunBackupResult {
  success: boolean;
  backupRecordId: string | null;
  timestampId: string | null;
  error?: string;
}

/**
 * Runs one backup end to end: create → checksum → verify → persist
 * BackupRecord. A failed backup is recorded with status FAILED and
 * `success: false` is returned — it is never reported as a success, per the
 * Center's core safety requirement (Phase 3).
 */
export async function runBackupAndRecord(options: {
  type: "MANUAL" | "PRE_RESTORE";
  createdBy: string;
  customBackupDir?: string;
}): Promise<RunBackupResult> {
  let metadata: Awaited<ReturnType<typeof createDatabaseBackup>> | null = null;

  try {
    metadata = await createDatabaseBackup({ customBackupDir: options.customBackupDir });
  } catch (err) {
    // createDatabaseBackup runs pg_dump via execSync — a failure there
    // embeds the connection string, credentials included, in the thrown
    // error's message. Sanitized here, at the point this project writes it
    // into BackupRecord.errorMessage (which the Center's UI renders
    // directly to the SUPER_ADMIN on a failed "Backup Now" — found during
    // final diff review, confirmed the raw password would have reached the
    // screen).
    const message = sanitizeRestoreErrorMessage(err);
    // Nothing to attach a checksum/verification to — record the failure with
    // whatever we know (nothing) rather than silently dropping it.
    const failed = await prisma.backupRecord.create({
      data: {
        timestampId: `failed_${Date.now()}`,
        type: options.type,
        status: "FAILED",
        errorMessage: message,
        createdBy: options.createdBy,
      },
    });
    return { success: false, backupRecordId: failed.id, timestampId: null, error: message };
  }

  const backupDir = resolveBackupDir(options.customBackupDir);
  const indexEntry: BackupIndexEntry = {
    timestamp: metadata.timestamp,
    timestampId: metadata.timestampId,
    gitCommit: metadata.gitCommit,
    dbHost: metadata.dbHost,
    projectRef: metadata.projectRef,
    sqlBackupFile: metadata.sqlBackupFile,
    compressedSqlBackupFile: metadata.compressedSqlBackupFile,
    jsonBackupFile: metadata.jsonBackupFile,
    metadataFile: metadata.metadataFile,
    totalSizeKb: metadata.totalSizeKb,
    status: "ACTIVE",
  };

  let sha256: string | null = null;
  const integrityFile = primaryIntegrityFile(indexEntry);
  if (integrityFile) {
    try {
      sha256 = await sha256File(path.join(backupDir, integrityFile));
    } catch {
      // Checksum failure doesn't invalidate the backup itself — verification below is authoritative.
      sha256 = null;
    }
  }

  let verification: Awaited<ReturnType<typeof verifyDatabaseBackup>> | null = null;
  let verifyError: string | null = null;
  try {
    verification = await verifyDatabaseBackup(metadata.timestampId, options.customBackupDir);
  } catch (err) {
    // Same sanitization as this function's first catch above, and as
    // reverifyBackup's catch below for this identical call — found missing
    // here during final pre-commit review. verifyDatabaseBackup is mostly
    // file checks + Prisma counts (lower risk than a raw execSync failure),
    // but this value flows into both verificationDetails and errorMessage
    // below, so it gets the same treatment as every other write to this
    // column rather than being the one call site that trusts raw err.message.
    verifyError = sanitizeRestoreErrorMessage(err);
  }

  const verified = verification?.verified === true;

  const record = await prisma.backupRecord.create({
    data: {
      timestampId: metadata.timestampId,
      type: options.type,
      status: verified ? "COMPLETED" : "FAILED",
      gitCommit: metadata.gitCommit,
      dbHost: metadata.dbHost,
      projectRef: metadata.projectRef,
      sqlBackupFile: metadata.sqlBackupFile,
      compressedSqlBackupFile: metadata.compressedSqlBackupFile,
      jsonBackupFile: metadata.jsonBackupFile,
      metadataFile: metadata.metadataFile,
      totalSizeKb: metadata.totalSizeKb,
      rowCounts: metadata.rowCounts,
      sha256,
      verifiedAt: verification ? new Date() : null,
      verificationDetails: verification
        ? JSON.parse(JSON.stringify(verification.results))
        : verifyError
          ? { error: verifyError }
          : undefined,
      errorMessage: verified ? null : (verifyError ?? "One or more verification checks failed."),
      createdBy: options.createdBy,
    },
  });

  return {
    success: verified,
    backupRecordId: record.id,
    timestampId: metadata.timestampId,
    error: verified ? undefined : (verifyError ?? "Backup completed but failed verification."),
  };
}

/** Re-verifies an existing backup on demand (Center's "Verify" action) and updates its BackupRecord. */
export async function reverifyBackup(backupRecordId: string, customBackupDir?: string) {
  const record = await prisma.backupRecord.findUnique({ where: { id: backupRecordId } });
  if (!record) {
    return { success: false, error: "Backup record not found." };
  }

  try {
    const verification = await verifyDatabaseBackup(record.timestampId, customBackupDir);
    const verified = verification.verified;

    await prisma.backupRecord.update({
      where: { id: record.id },
      data: {
        verifiedAt: new Date(),
        verificationDetails: JSON.parse(JSON.stringify(verification.results)),
        status: verified ? "COMPLETED" : "FAILED",
        errorMessage: verified ? null : "One or more verification checks failed on re-verify.",
      },
    });

    return { success: verified, results: verification.results };
  } catch (err) {
    // Same sanitization as runBackupAndRecord's catch above — verifyDatabaseBackup
    // is mostly file checks + Prisma counts (lower risk than a raw execSync
    // failure), but routing every write to this column through the same
    // sanitizer means there's one place to trust, not one per call site.
    const message = sanitizeRestoreErrorMessage(err);
    await prisma.backupRecord.update({
      where: { id: record.id },
      data: { status: "FAILED", errorMessage: message },
    });
    return { success: false, error: message };
  }
}
