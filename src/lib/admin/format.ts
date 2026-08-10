/** Formats a date as e.g. "20 Jul 2026" (fixed locale for stable SSR output). */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Formats a date with time as e.g. "20 Jul, 14:02" (fixed locale for stable
 * SSR output). The one shared formatter for anywhere same-day event
 * ordering matters — timelines, conversations, audit logs — as opposed to
 * `formatDate()`, which stays appropriate for genuinely date-granularity
 * facts (an order's placement day, a reseller's registration day).
 */
export function formatDateTime(date: Date): string {
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
