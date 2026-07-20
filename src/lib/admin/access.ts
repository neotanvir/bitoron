import type { User } from "@/lib/auth";

/**
 * Mock admin check. With the current localStorage auth, sessions carry no
 * roles, so admin access is granted to staff-shaped emails (local-part `admin`
 * or the `@bitoron.bd` domain). A real implementation would resolve this from
 * the RBAC roles/permissions modeled in `src/lib/database` — e.g. an "admin"
 * role — via a server-side session.
 *
 * Demo: log in with `admin@bitoron.bd` to reach `/admin`.
 */
export function isAdminUser(user: Pick<User, "email"> | null): boolean {
  if (!user) return false;
  const email = user.email.toLowerCase();
  const localPart = email.split("@")[0];
  return localPart === "admin" || email.endsWith("@bitoron.bd");
}
