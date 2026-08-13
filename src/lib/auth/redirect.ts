export const REDIRECT_PARAM = "redirect";

/**
 * Ensures a post-auth redirect target is a safe internal path. Rejects
 * absolute URLs and protocol-relative paths to prevent open redirects.
 */
export function sanitizeRedirect(
  value: string | string[] | null | undefined,
  fallback = "/",
): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return fallback;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return fallback;
}

/** Builds the login URL that returns to `destination` after authentication. */
export function buildLoginUrl(destination: string): string {
  const safe = sanitizeRedirect(destination);
  return safe === "/" ? "/login" : `/login?${REDIRECT_PARAM}=${encodeURIComponent(safe)}`;
}

/** Appends the redirect param to an internal auth path when a destination is set. */
export function withRedirect(path: string, destination: string): string {
  const safe = sanitizeRedirect(destination);
  return safe === "/" ? path : `${path}?${REDIRECT_PARAM}=${encodeURIComponent(safe)}`;
}

/** Resolves default dashboard route based on user roles when no explicit redirect is provided. */
export function getRoleDashboard(roles?: string[] | string | null): string {
  const roleList = Array.isArray(roles) ? roles : roles ? [roles] : [];
  if (roleList.includes("ADMIN") || roleList.includes("SUPER_ADMIN")) return "/admin";
  if (roleList.includes("RESELLER")) return "/reseller";
  return "/profile";
}
