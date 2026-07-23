import type { User } from "@/lib/auth";
import { resolveAdminRole } from "./rbac";

/**
 * Mock admin check. Delegates to the RBAC layer (`rbac.ts`), which derives a
 * role from the email since the current localStorage session carries none. A
 * real implementation would resolve this from a server-side session/role claim.
 *
 * Demo: log in with `admin@bitoron.bd` to reach `/admin`.
 */
export function isAdminUser(user: Pick<User, "email"> | null): boolean {
  return resolveAdminRole(user) !== null;
}
