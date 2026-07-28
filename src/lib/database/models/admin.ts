import type { ID, Timestamps } from "../common";

export type { AuditLog } from "./user";

export interface SystemSetting extends Timestamps {
  id: ID;
  key: string;
  value: unknown;
  description?: string | null;
  updatedBy?: ID | null;
}
