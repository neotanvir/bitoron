import type { AuditLog } from "@/lib/database";
import { prisma } from "@/lib/prisma";

export interface LogActionInput {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  ipAddress?: string;
  remarks?: string;
  /** Structured before/after or context data, merged alongside `remarks` into `AuditLog.details`. */
  details?: Record<string, unknown>;
}

export class AuditLogService {
  private static mockLogs: AuditLog[] = [];

  private static isLiveDbConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL);
  }

  public static clearAll(): void {
    this.mockLogs = [];
  }

  /**
   * Records an immutable admin audit log entry.
   */
  public static async logAction(input: LogActionInput): Promise<AuditLog> {
    const { actorId, action, targetType, targetId, ipAddress, remarks, details } = input;
    const now = new Date();
    const mergedDetails =
      remarks || details ? { ...(remarks ? { remarks } : {}), ...(details ?? {}) } : undefined;

    if (this.isLiveDbConfigured()) {
      const record = await prisma.auditLog.create({
        data: {
          userId: actorId,
          action,
          entityType: targetType,
          entityId: targetId,
          ipAddress: ipAddress ?? null,
          details: mergedDetails,
        },
      });
      return {
        id: record.id,
        actorId: record.userId ?? actorId,
        action: record.action,
        targetType: record.entityType,
        targetId: record.entityId ?? targetId,
        ipAddress: record.ipAddress,
        remarks: (record.details as { remarks?: string } | null)?.remarks ?? null,
        createdAt: record.createdAt,
      };
    }

    const log: AuditLog = {
      id: `adt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      actorId,
      action,
      targetType,
      targetId,
      ipAddress: ipAddress ?? null,
      remarks: remarks ?? null,
      createdAt: now,
    };

    this.mockLogs.unshift(log);
    return log;
  }

  /**
   * Queries audit logs filtered by target, actor, and/or action — extended
   * (Phase 3A) with an `action` filter and `take`/`skip` pagination for the
   * admin audit-log viewer, on top of the pre-existing filter set. Purely
   * additive: every existing call site that passes none of the new params
   * behaves exactly as before.
   */
  public static async getLogs(params?: {
    targetType?: string;
    targetId?: string;
    actorId?: string;
    action?: string;
    take?: number;
    skip?: number;
  }): Promise<AuditLog[]> {
    if (this.isLiveDbConfigured()) {
      const where: Record<string, unknown> = {};
      if (params?.targetType) where.targetType = params.targetType;
      if (params?.targetId) where.targetId = params.targetId;
      if (params?.actorId) where.actorId = params.actorId;
      if (params?.action) where.action = params.action;

      const records = await prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: params?.take,
        skip: params?.skip,
      });

      return records.map((r) => ({
        id: r.id,
        actorId: r.userId ?? "",
        action: r.action,
        targetType: r.entityType,
        targetId: r.entityId ?? "",
        ipAddress: r.ipAddress,
        remarks: (r.details as { remarks?: string } | null)?.remarks ?? null,
        details: (r.details as Record<string, unknown> | null) ?? undefined,
        createdAt: r.createdAt,
      }));
    }

    let filtered = [...this.mockLogs];
    if (params?.targetType) filtered = filtered.filter((l) => l.targetType === params.targetType);
    if (params?.targetId) filtered = filtered.filter((l) => l.targetId === params.targetId);
    if (params?.actorId) filtered = filtered.filter((l) => l.actorId === params.actorId);

    return filtered;
  }
}
