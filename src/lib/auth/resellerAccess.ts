import { useAuth } from "@/components/auth/AuthProvider";

/**
 * Resolves whether the current viewer may see reseller-facing information
 * (profit, commission, the Reseller Kit). True only for ADMIN and RESELLER
 * roles. Guests and retail (CUSTOMER) users never see reseller content.
 *
 * Mirrors the email-domain heuristic used by `AccountMenu` so the mock auth
 * (which may not set `role` explicitly) still resolves consistently. When real
 * auth lands, only the `user.role` check is needed.
 */
export function useCanSeeResellerInfo(): boolean {
  const { user, status } = useAuth();
  if (status !== "authenticated" || !user) return false;
  if (user.role === "ADMIN" || user.role === "RESELLER") return true;
  // Mock-auth fallback: staff/admin/reseller email domains.
  const email = user.email?.toLowerCase() ?? "";
  if (email.includes("admin") || email.includes("reseller")) return true;
  return false;
}
