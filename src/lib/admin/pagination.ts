/** Parses a `?page=` search param into a 1-based page number (defaults to 1). */
export function parsePageParam(value?: string | string[]): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
}
