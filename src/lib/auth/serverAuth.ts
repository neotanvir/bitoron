import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import type { UserRoleType } from "@prisma/client";
import { auth } from "@/lib/auth/betterAuth";
import { prisma } from "@/lib/prisma";

// Domain Error Types
export class AuthenticationError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class AuthorizationError extends Error {
  constructor(message = "Access forbidden") {
    super(message);
    this.name = "AuthorizationError";
  }
}

// Data Transfer Objects (DTOs) — Never expose raw Prisma models
export interface AuthIdentity {
  id: string;
  email: string | null;
  name: string;
}

export interface UserRolesAndPermissions {
  roles: string[];
  permissions: string[];
}

export interface AuthenticatedUser extends AuthIdentity {
  roles: string[];
  permissions: string[];
}

export type AllowedRoleInput = UserRoleType | (keyof typeof UserRoleType) | string;

/**
 * Request-scoped raw session lookup. Wrapped in React's cache() so every
 * call within one request execution — tryGetAuthenticatedUser() from the
 * root layout, requireAuth()/requireRole()/requirePermission() from admin
 * layouts/pages/actions — resolves from one underlying auth.api.getSession()
 * call instead of one each. Confirmed duplicated: a plain admin page load
 * called this twice (root layout + admin layout), independently, with no
 * caching between them.
 *
 * Same pattern and same safety properties as getCurrentUserRolesAndPermissions
 * below — request-scoped only, discarded the instant the request finishes.
 * Never a cross-request or cross-user cache, so a role change, logout, or
 * new login is reflected starting with the very next request; there's
 * nothing here that could go stale, so no invalidation logic is needed.
 */
const getCachedSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/**
 * Step 1: Authentication Only (Zero DB Queries)
 * Verifies session with Better Auth using headers() and returns standard AuthIdentity DTO.
 * Throws AuthenticationError if session is missing or expired.
 */
export async function requireAuth(): Promise<AuthIdentity> {
  const session = await getCachedSession();
  if (!session?.user?.id) {
    throw new AuthenticationError("AUTHENTICATION_REQUIRED");
  }

  return {
    id: session.user.id,
    email: session.user.email ?? null,
    name: session.user.name,
  };
}

/**
 * The current Better Auth session's id (not its token), or null when there is
 * no session. Used to bind security-critical authorizations (restore codes)
 * to the session that requested them; callers must hash it before storing.
 */
export async function getCurrentSessionId(): Promise<string | null> {
  const session = await getCachedSession();
  return session?.session?.id ?? null;
}

/**
 * Safe Non-Throwing Authentication Check (For Layouts, Navbars, AuthProvider Initializer)
 * Returns AuthenticatedUser DTO if a valid session exists, or `null` if unauthenticated/guest.
 * Never throws an error.
 */
export async function tryGetAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  try {
    const session = await getCachedSession();
    if (!session?.user?.id) return null;

    const { roles, permissions } = await getCurrentUserRolesAndPermissions(session.user.id);

    return {
      id: session.user.id,
      email: session.user.email ?? null,
      name: session.user.name,
      roles,
      permissions,
    };
  } catch {
    return null;
  }
}

/**
 * Step 2: Request-Scoped Role & Permission Loader
 * Uses React cache() so multiple auth checks within a single request execution
 * run the Prisma join query ONCE. Returns simple DTO arrays.
 */
export const getCurrentUserRolesAndPermissions = cache(
  async (userId: string): Promise<UserRolesAndPermissions> => {
    const userRoles = await prisma.userRole.findMany({
      where: { userId },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    const roles = userRoles.map((ur) => ur.role.name);
    const permissionsSet = new Set<string>();

    for (const ur of userRoles) {
      if (ur.role?.permissions) {
        for (const rp of ur.role.permissions) {
          if (rp.permission?.key) {
            permissionsSet.add(rp.permission.key);
          }
        }
      }
    }

    return {
      roles,
      permissions: Array.from(permissionsSet),
    };
  }
);

/**
 * Step 3: Authorization — Require Role
 * Verifies identity via requireAuth(), then checks role against request-scoped loader.
 */
export async function requireRole(
  allowedRoles: AllowedRoleInput | AllowedRoleInput[]
): Promise<AuthenticatedUser> {
  const identity = await requireAuth();
  const { roles, permissions } = await getCurrentUserRolesAndPermissions(identity.id);

  const targets = (Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles]).map(String);
  const hasRole = roles.some((r) => targets.includes(r));

  if (!hasRole) {
    throw new AuthorizationError(`FORBIDDEN: Required role [${targets.join(", ")}] not assigned`);
  }

  return {
    ...identity,
    roles,
    permissions,
  };
}

/**
 * Step 4: Authorization — Require Permission
 * Verifies identity via requireAuth(), then checks permission key against request-scoped loader.
 */
export async function requirePermission(
  requiredPermissions: string | string[]
): Promise<AuthenticatedUser> {
  const identity = await requireAuth();
  const { roles, permissions } = await getCurrentUserRolesAndPermissions(identity.id);

  const targets = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
  const isSuperAdmin = roles.includes("SUPER_ADMIN");
  const hasPermission = isSuperAdmin || permissions.some((p) => targets.includes(p));

  if (!hasPermission) {
    throw new AuthorizationError(`FORBIDDEN: Required permission [${targets.join(", ")}] not assigned`);
  }

  return {
    ...identity,
    roles,
    permissions,
  };
}

// Role-hierarchy helpers (`getHighestRole`-equivalent, `canManageUser`) now
// live in `@/lib/admin/rbac` as `highestRoleOf`/`canManageUser` — pure
// functions with no server-only dependency, so they're usable from client
// components too (e.g. to enable/disable admin UI controls), not just here.
