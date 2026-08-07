/**
 * Roles that may see reseller-facing information and reseller-only catalog
 * items. Kept dependency-free (no client hooks, no server-only imports) so it
 * can be shared between the client-side `useCanSeeResellerInfo` hook and
 * server-rendered pages resolving which product-availability channel to use.
 */
const RESELLER_VISIBLE_ROLES = new Set(["ADMIN", "SUPER_ADMIN", "RESELLER"]);

export function isResellerVisibleRole(roles: string[]): boolean {
  return roles.some((role) => RESELLER_VISIBLE_ROLES.has(role));
}
