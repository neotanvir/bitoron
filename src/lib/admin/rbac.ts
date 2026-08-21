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

/** Resolves the single highest-ranked role in a raw role-name array, or `null` if none match. Pure — safe for client and server use. */
export function highestRoleOf(roles: string[]): Role | null {
  let highest: Role | null = null;
  for (const roleName of roles) {
    if (!(ROLE_VALUES as readonly string[]).includes(roleName)) continue;
    const candidate = roleName as Role;
    if (highest === null || ROLE_RANK[candidate] > ROLE_RANK[highest]) {
      highest = candidate;
    }
  }
  return highest;
}

/**
 * Phase 2C-B final hierarchy rule — the one place "can this actor act on
 * this target user" is decided, reused by every identity-management action
 * (suspend/reactivate, profile edit, session revoke, password-reset
 * trigger) and by the admin UI to enable/disable the corresponding
 * controls. SUPER_ADMIN is the only protected root role (design rule #2):
 * - SUPER_ADMIN may act on anyone.
 * - ADMIN may act on anyone except a target who holds SUPER_ADMIN.
 * - MANAGER may act only on a target holding no admin-tier role at all
 *   (i.e. RESELLER/CUSTOMER/no role) — never ADMIN, MANAGER, or SUPER_ADMIN.
 * - Anyone else (RESELLER/CUSTOMER callers) is not expected to reach these
 *   actions at all — they fail the outer `requireRole` first.
 *
 * Client-side use is UI convenience only — every write action re-applies
 * this same check server-side, which remains the authoritative gate.
 */
export function canManageUser(actorRoles: string[], targetRoles: string[]): boolean {
  const actorRole = highestRoleOf(actorRoles);
  const targetRole = highestRoleOf(targetRoles);

  if (actorRole === "SUPER_ADMIN") return true;
  // BTR-040: Privileged account protection — only a SUPER_ADMIN caller can
  // manage, suspend, reactivate, or modify accounts holding SUPER_ADMIN, ADMIN, or MANAGER roles.
  if (targetRole === "SUPER_ADMIN" || targetRole === "ADMIN" || targetRole === "MANAGER") return false;
  if (actorRole === "ADMIN") return true;
  if (actorRole === "MANAGER") return targetRole === null || targetRole === "RESELLER" || targetRole === "CUSTOMER";
  return false;
}

/**
 * Resolves a user's admin role from server-verified roles only (Better Auth
 * session + database `UserRole` assignments). No email/domain-based fallback:
 * an account's admin standing must always come from an actual DB role grant.
 */
export function resolveAdminRole(
  user: { role?: string; roles?: string[] } | null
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
