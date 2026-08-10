"use server";

import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { resolveActors, actorLabel } from "@/lib/admin/actorResolution";

export interface AuditLogRow {
  id: string;
  actorId: string | null;
  actorLabel: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

/**
 * Admin audit-log viewer read action — the first caller of
 * `AuditLogService.getLogs()`, which previously had zero callers anywhere
 * in the codebase despite the table being written pervasively (Phase 3A
 * audit finding). ADMIN/SUPER_ADMIN only — deliberately excludes MANAGER,
 * since the log surfaces every privileged action platform-wide, including
 * financial approvals and other admins' role changes, which sit beyond
 * MANAGER's operational scope.
 */
export async function getAuditLogAction(params?: {
  targetType?: string;
  targetId?: string;
  actorId?: string;
  action?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ success: boolean; rows: AuditLogRow[]; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const pageSize = Math.min(params?.pageSize ?? 50, 200);
    const page = Math.max(params?.page ?? 1, 1);

    const logs = await AuditLogService.getLogs({
      targetType: params?.targetType,
      targetId: params?.targetId,
      actorId: params?.actorId,
      action: params?.action,
      take: pageSize,
      skip: (page - 1) * pageSize,
    });

    const actors = await resolveActors(logs.map((l) => l.actorId ?? null));

    const rows: AuditLogRow[] = logs.map((l) => ({
      id: l.id,
      actorId: l.actorId ?? null,
      actorLabel: actorLabel(l.actorId ? actors.get(l.actorId) : undefined),
      action: l.action,
      targetType: l.targetType ?? null,
      targetId: l.targetId ?? null,
      details: l.details ?? null,
      createdAt: l.createdAt.toISOString(),
    }));

    return { success: true, rows };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load audit log.";
    return { success: false, rows: [], error: message };
  }
}
