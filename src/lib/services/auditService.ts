import type { AuditLog, ID } from "@/lib/database";
import { PrismaAuditLogRepository } from "@/lib/repositories/prisma/admin";

export class AuditService {
  private auditRepo = new PrismaAuditLogRepository();

  async logEvent(params: {
    userId?: ID | null;
    action: string;
    entityType: string;
    entityId?: ID | null;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<AuditLog> {
    return this.auditRepo.logEvent({
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      details: params.details || {},
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
    });
  }

  async queryLogs(params: {
    userId?: ID;
    action?: string;
    entityType?: string;
    entityId?: ID;
    page?: number;
    pageSize?: number;
  }) {
    return this.auditRepo.query({
      userId: params.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      pagination: {
        page: params.page || 1,
        pageSize: params.pageSize || 20,
      },
    });
  }
}

export const auditService = new AuditService();
