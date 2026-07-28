import type { ID, Timestamps } from "../common";

export interface AuditLog {
  id: ID;
  userId?: ID | null;
  action: string;
  entityType: string;
  entityId?: ID | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
}

export interface SystemSetting extends Timestamps {
  id: ID;
  key: string;
  value: unknown;
  description?: string | null;
  updatedBy?: ID | null;
}
