import { resolveAdminRole } from "./rbac";

/**
 * Checks if user has admin access based on server-verified roles or legacy fallback.
 */
export function isAdminUser(
  user: { email?: string | null; role?: string; roles?: string[] } | null
): boolean {
  if (!user) return false;
  if (Array.isArray(user.roles)) {
    return user.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN" || r === "MANAGER");
  }
  return resolveAdminRole(user) !== null;
}
