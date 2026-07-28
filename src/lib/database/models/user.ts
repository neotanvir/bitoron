import type { ID, Timestamps } from "../common";
import type { UserStatus } from "../enums";

/** An account holder — customer, reseller, and/or admin (roles are separate). */
export interface User extends Timestamps {
  id: ID;
  /** Unique login identifier. */
  email: string | null;
  emailVerifiedAt: Date | null;
  /** Unique when present. */
  phone: string;
  name: string;
  /** Null for social-only / passwordless accounts. Never exposed to the client. */
  passwordHash: string | null;
  avatarUrl: string | null;
  role: "CUSTOMER" | "RESELLER" | "ADMIN" | "STAFF";
  status: UserStatus;
  createdBy?: string | null;
  updatedBy?: string | null;
}

/** A named set of permissions (e.g. "customer", "reseller", "admin"). */
export interface Role extends Timestamps {
  id: ID;
  /** Unique role name. */
  name: string;
  description: string | null;
}

/** A single capability, e.g. "product.create" or "order.refund". */
export interface Permission extends Timestamps {
  id: ID;
  /** Unique, dot-namespaced key. */
  key: string;
  description: string | null;
}

/** Join entity: the roles held by a user (many-to-many). */
export interface UserRole {
  userId: ID;
  roleId: ID;
  assignedAt: Date;
}

/** Join entity: the permissions granted by a role (many-to-many). */
export interface RolePermission {
  roleId: ID;
  permissionId: ID;
}

/** Immutable administrative action log entry. */
export interface AuditLog {
  id: ID;
  actorId?: ID | null;
  userId?: ID | null;
  action: string;
  targetType?: string;
  entityType?: string;
  targetId?: ID | null;
  entityId?: ID | null;
  ipAddress?: string | null;
  remarks?: string | null;
  details?: Record<string, unknown>;
  userAgent?: string | null;
  createdAt: Date;
}
