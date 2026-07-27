import type { AuditLog } from "@/lib/database";
import { prisma } from "@/lib/prisma";

export interface LogActionInput {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  ipAddress?: string;
  remarks?: string;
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
    const { actorId, action, targetType, targetId, ipAddress, remarks } = input;
    const now = new Date();

    if (this.isLiveDbConfigured()) {
      const record = await prisma.auditLog.create({
        data: {
          actorId,
          action,
          targetType,
          targetId,
          ipAddress: ipAddress ?? null,
          remarks: remarks ?? null,
        },
      });
      return {
        id: record.id,
        actorId: record.actorId,
        action: record.action,
        targetType: record.targetType,
        targetId: record.targetId,
        ipAddress: record.ipAddress,
        remarks: record.remarks,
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
   * Queries audit logs filtered by target or actor.
   */
  public static async getLogs(params?: {
    targetType?: string;
    targetId?: string;
    actorId?: string;
  }): Promise<AuditLog[]> {
    if (this.isLiveDbConfigured()) {
      const where: Record<string, unknown> = {};
      if (params?.targetType) where.targetType = params.targetType;
      if (params?.targetId) where.targetId = params.targetId;
      if (params?.actorId) where.actorId = params.actorId;

      const records = await prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
      });

      return records.map((r) => ({
        id: r.id,
        actorId: r.actorId,
        action: r.action,
        targetType: r.targetType,
        targetId: r.targetId,
        ipAddress: r.ipAddress,
        remarks: r.remarks,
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
