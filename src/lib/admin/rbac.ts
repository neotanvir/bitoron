import type { User } from "@/lib/auth";

/**
 * Role-based access control for the platform. Two concerns live here:
 *
 *  - the full role hierarchy (`Role`) used to label and manage user records, and
 *  - the admin subset (`AdminRole`) that governs what the currently signed-in
 *    staff member may do inside `/admin`.
 *
 * The session mock carries no roles, so `resolveAdminRole` derives one from the
 * email (see demo accounts below). A real implementation swaps only that
 * function for a server-resolved role claim — every `can*` permission check and
 * every component stays identical, which is the point of centralizing it here.
 *
 * Demo accounts (any password):
 *   superadmin@bitoron.bd → Super Admin
 *   manager@bitoron.bd    → Manager
 *   admin@bitoron.bd      → Admin  (any *@bitoron.bd is Admin)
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
 * Resolves the admin role for a session user, or `null` if they may not enter
 * the admin area. Specific local-parts win over the `@bitoron.bd` catch-all.
 */
export function resolveAdminRole(user: Pick<User, "email"> | null): AdminRole | null {
  if (!user) return null;
  const email = user.email.toLowerCase();
  const localPart = email.split("@")[0];

  if (localPart === "superadmin" || localPart === "super") return "SUPER_ADMIN";
  if (localPart === "manager") return "MANAGER";
  if (localPart === "admin" || email.endsWith("@bitoron.bd")) return "ADMIN";
  return null;
}

// `isAdminUser` is provided by `./access` (which delegates here) to keep a
// single public export of that name from `@/lib/admin`.

// --- Permissions ------------------------------------------------------------
//
// Order statuses that count as "completed" for the purposes of Manager delete
// restrictions.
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

/**
 * Super Admin / Admin may delete any order. Managers may delete orders that are
 * not yet completed.
 */
export function canDeleteOrder(role: AdminRole | null, status: string): boolean {
  if (role === null) return false;
  if (role === "SUPER_ADMIN" || role === "ADMIN") return true;
  return !COMPLETED_ORDER_STATUSES.includes(status as (typeof COMPLETED_ORDER_STATUSES)[number]);
}
