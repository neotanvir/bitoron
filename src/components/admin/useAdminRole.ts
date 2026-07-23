"use client";

import { useAuth } from "@/components/auth/AuthProvider";
import { resolveAdminRole, type AdminRole } from "@/lib/admin/rbac";

/** The current signed-in staff member's admin role, or null if not an admin. */
export function useAdminRole(): AdminRole | null {
  const { user } = useAuth();
  return resolveAdminRole(user);
}
