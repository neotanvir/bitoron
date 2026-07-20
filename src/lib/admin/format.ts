/** Formats a date as e.g. "20 Jul 2026" (fixed locale for stable SSR output). */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
