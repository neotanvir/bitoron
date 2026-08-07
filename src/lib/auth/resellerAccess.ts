import { useAuth } from "@/components/auth/AuthProvider";
import { isResellerVisibleRole } from "@/lib/auth/resellerRoles";

/**
 * Resolves whether the current viewer may see reseller-facing information
 * (profit, commission, the Reseller Kit). True for ADMIN, SUPER_ADMIN, and RESELLER roles.
 * Guests and retail (CUSTOMER) users never see reseller content.
 * Reads server-verified roles from `useAuth()`.
 */
export function useCanSeeResellerInfo(): boolean {
  const { user, status } = useAuth();
  if (status !== "authenticated" || !user) return false;

  const roles =
    "roles" in user && Array.isArray(user.roles)
      ? user.roles
      : "role" in user && user.role
        ? [user.role]
        : [];

  return isResellerVisibleRole(roles);
}
