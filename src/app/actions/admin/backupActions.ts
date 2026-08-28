"use server";

import { spawn } from "child_process";
import path from "path";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { runBackupAndRecord, reverifyBackup } from "@/lib/backup/core";
import { readBackupIndex, readBackupMetadata, checkLocalBackupFiles } from "@/lib/backup";
import { readRestoreLogForRequest } from "@/lib/backup/restoreLog";
import {
  createRestoreRequest,
  sendRestoreCode,
  verifyRestoreRequestCode,
  abortRestoreRequest,
} from "@/lib/backup/restoreFlow";

/**
 * Every action in this file is SUPER_ADMIN-only — no exceptions, matching
 * the emailTemplateActions.ts precedent (updateEmailTemplateAction). ADMIN
 * and MANAGER must be blocked here even though they already can't see the
 * nav link or reach the page guard — this is the layer that actually
 * matters; see AdminSidebar's NAV_ITEM_ROLES comment and
 * app/admin/backup-recovery/page.tsx's own requireRole re-check for the
 * other two layers of the same rule.
 */

function handleActionError(error: unknown, fallback: string): { success: false; error: string } {
  const message = error instanceof Error ? error.message : fallback;
  return { success: false, error: message };
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export interface BackupStatusSummary {
  lastSuccessfulBackup: { timestampId: string; timestamp: string; totalSizeKb: number; verifiedAt: string | null } | null;
  lastVerification: { timestampId: string; verifiedAt: string; passed: boolean } | null;
  backupCount: number;
  hostingerConfigured: boolean;
}

export async function getBackupStatusAction(): Promise<{ success: boolean; data?: BackupStatusSummary; error?: string }> {
  try {
    await requireRole(["SUPER_ADMIN"]);

    const [lastCompleted, lastVerified, count] = await Promise.all([
      prisma.backupRecord.findFirst({ where: { status: "COMPLETED", type: "MANUAL" }, orderBy: { createdAt: "desc" } }),
      prisma.backupRecord.findFirst({ where: { verifiedAt: { not: null } }, orderBy: { verifiedAt: "desc" } }),
      prisma.backupRecord.count({ where: { type: "MANUAL" } }),
    ]);

    return {
      success: true,
      data: {
        lastSuccessfulBackup: lastCompleted
          ? {
              timestampId: lastCompleted.timestampId,
              timestamp: lastCompleted.createdAt.toISOString(),
              totalSizeKb: lastCompleted.totalSizeKb ?? 0,
              verifiedAt: lastCompleted.verifiedAt?.toISOString() ?? null,
            }
          : null,
        lastVerification: lastVerified
          ? {
              timestampId: lastVerified.timestampId,
              verifiedAt: lastVerified.verifiedAt!.toISOString(),
              passed: lastVerified.status === "COMPLETED",
            }
          : null,
        backupCount: count,
        hostingerConfigured: Boolean(process.env.HOSTINGER_SFTP_HOST && process.env.HOSTINGER_SFTP_USER),
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to load backup status.");
  }
}

export interface BackupHistoryRow {
  id: string | null; // null when the row only exists in backup_index.json, not yet in BackupRecord
  timestampId: string;
  timestamp: string;
  gitCommit: string;
  type: "MANUAL" | "PRE_RESTORE" | "UNKNOWN";
  totalSizeKb: number;
  sqlDumpPresent: boolean;
  jsonSnapshotPresent: boolean;
  verified: boolean | null;
  sftpUploaded: boolean;
  status: string;
}

export async function getBackupHistoryAction(): Promise<{ success: boolean; data?: BackupHistoryRow[]; error?: string }> {
  try {
    await requireRole(["SUPER_ADMIN"]);

    const [indexEntries, records] = await Promise.all([
      Promise.resolve(readBackupIndex()),
      prisma.backupRecord.findMany({ orderBy: { createdAt: "desc" } }),
    ]);
    const byTimestampId = new Map(records.map((r) => [r.timestampId, r]));

    const rows: BackupHistoryRow[] = indexEntries.map((entry) => {
      const record = byTimestampId.get(entry.timestampId);
      const files = checkLocalBackupFiles(entry);
      return {
        id: record?.id ?? null,
        timestampId: entry.timestampId,
        timestamp: entry.timestamp,
        gitCommit: entry.gitCommit,
        type: record?.type ?? "UNKNOWN",
        totalSizeKb: entry.totalSizeKb,
        sqlDumpPresent: files.some((f) => (f.file.endsWith(".sql") || f.file.endsWith(".sql.gz")) && f.exists),
        jsonSnapshotPresent: files.some((f) => f.file.includes("_data_") && f.exists),
        verified: record ? record.status === "COMPLETED" : null,
        sftpUploaded: record?.sftpUploaded ?? false,
        status: entry.status,
      };
    });

    return { success: true, data: rows };
  } catch (error) {
    return handleActionError(error, "Failed to load backup history.");
  }
}

export async function getBackupDetailAction(timestampId: string) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const entry = readBackupIndex().find((e) => e.timestampId === timestampId);
    if (!entry) return { success: false as const, error: "Backup not found." };
    const metadata = readBackupMetadata(entry);
    const files = checkLocalBackupFiles(entry);
    const record = await prisma.backupRecord.findUnique({ where: { timestampId } });
    return { success: true as const, data: { entry, metadata, files, record } };
  } catch (error) {
    return handleActionError(error, "Failed to load backup detail.");
  }
}

// ---------------------------------------------------------------------------
// Backup Now / Verify
// ---------------------------------------------------------------------------

export async function createManualBackupAction() {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);
    const result = await runBackupAndRecord({ type: "MANUAL", createdBy: admin.id });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: result.success ? "BACKUP_CREATED" : "BACKUP_FAILED",
      targetType: "BackupRecord",
      targetId: result.backupRecordId ?? "unknown",
      details: { timestampId: result.timestampId, error: result.error },
    });

    revalidatePath("/admin/backup-recovery");
    return result;
  } catch (error) {
    return handleActionError(error, "Backup failed unexpectedly.");
  }
}

export async function reverifyBackupAction(backupRecordId: string) {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);
    const result = await reverifyBackup(backupRecordId);
    await AuditLogService.logAction({
      actorId: admin.id,
      action: "BACKUP_REVERIFIED",
      targetType: "BackupRecord",
      targetId: backupRecordId,
      details: { success: result.success },
    });
    revalidatePath("/admin/backup-recovery");
    return result;
  } catch (error) {
    return handleActionError(error, "Verification failed unexpectedly.");
  }
}

// ---------------------------------------------------------------------------
// Restore flow
// ---------------------------------------------------------------------------

export async function requestRestoreAction(backupId: string) {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);
    const result = await createRestoreRequest({ backupId, requestedBy: admin.id });
    if (!result.ok) return { success: false as const, error: result.reason };

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "RESTORE_REQUESTED",
      targetType: "RestoreRequest",
      targetId: result.requestId,
      details: { backupId },
    });

    const codeResult = await sendRestoreCode({ requestId: result.requestId, requestedByEmail: admin.email ?? "" });
    if (!codeResult.ok) return { success: false as const, error: codeResult.reason, requestId: result.requestId };

    return { success: true as const, requestId: result.requestId };
  } catch (error) {
    return handleActionError(error, "Failed to start restore request.");
  }
}

export async function verifyRestoreCodeAction(requestId: string, code: string) {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);
    const result = await verifyRestoreRequestCode({ requestId, submittedCode: code });
    if (result.ok) {
      await AuditLogService.logAction({
        actorId: admin.id,
        action: "RESTORE_CODE_VERIFIED",
        targetType: "RestoreRequest",
        targetId: requestId,
      });
    }
    return result.ok ? { success: true as const } : { success: false as const, error: result.reason };
  } catch (error) {
    return handleActionError(error, "Code verification failed unexpectedly.");
  }
}

export async function abortRestoreAction(requestId: string) {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);
    const result = await abortRestoreRequest(requestId, `Aborted by ${admin.email ?? admin.id}`);
    if (result.ok) {
      await AuditLogService.logAction({
        actorId: admin.id,
        action: "RESTORE_ABORTED",
        targetType: "RestoreRequest",
        targetId: requestId,
      });
    }
    return result.ok ? { success: true as const } : { success: false as const, error: result.reason };
  } catch (error) {
    return handleActionError(error, "Failed to abort restore request.");
  }
}

/**
 * Spawns the restore executor detached and returns immediately — the actual
 * emergency-backup→restore→health-check sequence runs out-of-process (see
 * scripts/db-restore.ts's header for why). This action's only job is to
 * confirm CODE_VERIFIED and start the process; it does not wait for it.
 */
export async function beginRestoreAction(requestId: string) {
  try {
    const admin = await requireRole(["SUPER_ADMIN"]);
    const request = await prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (!request) return { success: false as const, error: "Restore request not found." };
    if (request.status !== "CODE_VERIFIED") {
      return { success: false as const, error: `Request is not authorized to execute (status: ${request.status}).` };
    }

    const projectRoot = path.resolve(process.cwd());
    const child = spawn(
      process.execPath,
      [path.join(projectRoot, "node_modules", ".bin", "tsx"), path.join(projectRoot, "scripts", "db-restore.ts"), requestId],
      { cwd: projectRoot, detached: true, stdio: "ignore" },
    );
    child.unref();

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "RESTORE_EXECUTOR_SPAWNED",
      targetType: "RestoreRequest",
      targetId: requestId,
      details: { pid: child.pid },
    });

    revalidatePath("/admin/backup-recovery");
    return { success: true as const };
  } catch (error) {
    return handleActionError(error, "Failed to start the restore executor.");
  }
}

export async function getRestoreStatusAction(requestId: string) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const request = await prisma.restoreRequest.findUnique({ where: { id: requestId } });
    if (!request) return { success: false as const, error: "Restore request not found." };
    const log = readRestoreLogForRequest(requestId);
    return { success: true as const, data: { request, log } };
  } catch (error) {
    return handleActionError(error, "Failed to load restore status.");
  }
}
