/** Formats a date as e.g. "20 Jul 2026" (fixed locale for stable SSR output). */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Formats a date with time as e.g. "20 Jul, 11:30 PM" (12-hour, fixed locale
 * for stable SSR output). The one shared formatter for anywhere same-day
 * event ordering matters — timelines, conversations, audit logs — as
 * opposed to `formatDate()`, which stays appropriate for genuinely
 * date-granularity facts (an order's placement day, a reseller's
 * registration day).
 *
 * Built from `formatToParts` rather than a plain `toLocaleString` call
 * because `en-GB`'s built-in AM/PM marker renders lowercase ("11:30 pm") —
 * this uppercases just that part while leaving the day/month ordering and
 * everything else untouched.
 */
export function formatDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  return parts
    .map((part) => (part.type === "dayPeriod" ? part.value.toUpperCase() : part.value))
    .join("");
}
