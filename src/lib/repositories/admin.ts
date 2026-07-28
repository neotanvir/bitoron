import type { AuditLog, ID, SystemSetting } from "@/lib/database";
import type { CreateInput, PaginatedResult, Pagination, Repository } from "./base";

export interface AuditLogQuery {
  userId?: ID;
  action?: string;
  entityType?: string;
  entityId?: ID;
  pagination?: Pagination;
}

export interface AuditLogRepository extends Repository<AuditLog> {
  query(params: AuditLogQuery): Promise<PaginatedResult<AuditLog>>;
  logEvent(input: Omit<CreateInput<AuditLog>, "id" | "createdAt">): Promise<AuditLog>;
}

export interface SystemSettingRepository extends Repository<SystemSetting> {
  findByKey(key: string): Promise<SystemSetting | null>;
  setSetting(key: string, value: unknown, description?: string): Promise<SystemSetting>;
  listAll(): Promise<SystemSetting[]>;
}
