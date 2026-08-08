/**
 * Reusable date-range presets for admin reports (dashboard today, future
 * reports). Ranges are anchored to a fixed demo "now" so the seeded mock data
 * (orders placed around 2026-07-20) falls inside the recent presets; a real
 * build would simply use `new Date()`.
 */

export type DateRangePreset =
  | "today"
  | "yesterday"
  | "last7"
  | "last30"
  | "thisMonth"
  | "lastMonth"
  | "last6months"
  | "last12months"
  | "custom";

export interface DateRange {
  preset: DateRangePreset;
  start: Date;
  end: Date;
  label: string;
}

export const DATE_RANGE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last7", label: "Last 7 Days" },
  { value: "last30", label: "Last 30 Days" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "last6months", label: "Last 6 Months" },
  { value: "last12months", label: "Last 12 Months" },
  { value: "custom", label: "Custom Range" },
];

/** Retained for tests/fixtures that want a stable reference date — no longer the default `now` for computeRange (see below), since that made "Today" silently anchor to a fixed past date in production. */
export const DEMO_NOW = new Date("2026-07-31T12:00:00Z");

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

export function formatRangeLabel(start: Date, end: Date): string {
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return startOfDay(start).getTime() === startOfDay(end).getTime()
    ? fmt(start)
    : `${fmt(start)} – ${fmt(end)}`;
}

export function computeRange(
  preset: DateRangePreset,
  custom?: { start: string; end: string },
  now: Date = new Date(),
): DateRange {
  const label = DATE_RANGE_PRESETS.find((p) => p.value === preset)?.label ?? "Custom Range";

  switch (preset) {
    case "today":
      return { preset, start: startOfDay(now), end: endOfDay(now), label };
    case "yesterday": {
      const y = addDays(now, -1);
      return { preset, start: startOfDay(y), end: endOfDay(y), label };
    }
    case "last7":
      return { preset, start: startOfDay(addDays(now, -6)), end: endOfDay(now), label };
    case "last30":
      return { preset, start: startOfDay(addDays(now, -29)), end: endOfDay(now), label };
    case "thisMonth": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { preset, start: startOfDay(start), end: endOfDay(now), label };
    }
    case "lastMonth": {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return { preset, start: startOfDay(start), end: endOfDay(end), label };
    }
    case "last6months":
      return { preset, start: startOfDay(addMonths(now, -6)), end: endOfDay(now), label };
    case "last12months":
      return { preset, start: startOfDay(addMonths(now, -12)), end: endOfDay(now), label };
    case "custom": {
      const start = custom?.start ? new Date(custom.start) : startOfDay(now);
      const end = custom?.end ? new Date(custom.end) : endOfDay(now);
      return {
        preset,
        start: startOfDay(start),
        end: endOfDay(end),
        label: formatRangeLabel(start, end),
      };
    }
  }
}

/** The equal-length window immediately preceding `range`, for period-over-period deltas. */
export function previousRange(range: DateRange): { start: Date; end: Date } {
  const durationMs = range.end.getTime() - range.start.getTime();
  const end = new Date(range.start.getTime() - 1);
  const start = new Date(end.getTime() - durationMs);
  return { start, end };
}

export function inRange(iso: string, start: Date, end: Date): boolean {
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t <= end.getTime();
}
