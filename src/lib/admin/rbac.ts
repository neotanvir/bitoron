/**
 * Role-based access control for the platform.
 */

export const ROLE_VALUES = ["SUPER_ADMIN", "ADMIN", "MANAGER", "RESELLER", "CUSTOMER"] as const;
export type Role = (typeof ROLE_VALUES)[number];

export const ADMIN_ROLE_VALUES = ["SUPER_ADMIN", "ADMIN", "MANAGER"] as const;
export type AdminRole = (typeof ADMIN_ROLE_VALUES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  MANAGER: "Manager",
  RESELLER: "Reseller",
  CUSTOMER: "Customer",
};

/** Higher number = more authority. Used for hierarchy comparisons / future RBAC. */
export const ROLE_RANK: Record<Role, number> = {
  SUPER_ADMIN: 5,
  ADMIN: 4,
  MANAGER: 3,
  RESELLER: 2,
  CUSTOMER: 1,
};

export function isAdminRole(role: Role): role is AdminRole {
  return role === "SUPER_ADMIN" || role === "ADMIN" || role === "MANAGER";
}

/** True when `role` sits at or above `minimum` in the hierarchy. */
export function hasAtLeast(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/**
 * @deprecated Legacy role resolver. Use server-verified user.roles from session context instead.
 */
export function resolveAdminRole(
  user: { email?: string | null; role?: string; roles?: string[] } | null
): AdminRole | null {
  if (!user) return null;
  if (Array.isArray(user.roles)) {
    if (user.roles.includes("SUPER_ADMIN")) return "SUPER_ADMIN";
    if (user.roles.includes("MANAGER")) return "MANAGER";
    if (user.roles.includes("ADMIN")) return "ADMIN";
  }
  if (user.role && isAdminRole(user.role as Role)) {
    return user.role as AdminRole;
  }
  const email = user.email ? user.email.toLowerCase() : "";
  const localPart = email.split("@")[0];

  if (localPart === "superadmin" || localPart === "super") return "SUPER_ADMIN";
  if (localPart === "manager") return "MANAGER";
  if (localPart === "admin" || email.endsWith("@bitoron.bd")) return "ADMIN";
  return null;
}

// --- Permissions ------------------------------------------------------------

export const COMPLETED_ORDER_STATUSES = ["DELIVERED"] as const;

export function canManageOrders(role: AdminRole | null): boolean {
  return role !== null;
}

export function canCreateOrders(role: AdminRole | null): boolean {
  return role !== null;
}

export function canEditOrders(role: AdminRole | null): boolean {
  return role !== null;
}

export function canDeleteOrder(role: AdminRole | null, status: string): boolean {
  if (role === null) return false;
  if (role === "SUPER_ADMIN" || role === "ADMIN") return true;
  return !COMPLETED_ORDER_STATUSES.includes(status as (typeof COMPLETED_ORDER_STATUSES)[number]);
}
