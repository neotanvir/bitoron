import type { ReactNode } from "react";

export type BadgeTone = "gray" | "green" | "amber" | "red" | "blue";

const toneClasses: Record<BadgeTone, string> = {
  gray: "bg-gray-100 text-ink-600",
  green: "bg-success-500/10 text-success-600",
  amber: "bg-amber-100 text-amber-700",
  red: "bg-accent-500/10 text-accent-500",
  blue: "bg-sky-100 text-sky-700",
};

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

export default function Badge({ tone = "gray", children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}

/** Maps a domain status string to a badge tone for consistent status pills. */
export function statusTone(status: string): BadgeTone {
  const value = status.toUpperCase();
  if (["ACTIVE", "DELIVERED", "PUBLISHED", "COMPLETED", "PAID", "APPROVED", "HOLD_APPLIED"].includes(value)) {
    return "green";
  }
  if (["PENDING", "PROCESSING", "REQUESTED", "AUTHORIZED", "CONFIRMED"].includes(value)) {
    return "amber";
  }
  if (
    ["CANCELLED", "REJECTED", "FAILED", "SUSPENDED", "RETURNED", "REFUNDED", "OUT_OF_STOCK", "INACTIVE"].includes(
      value,
    )
  ) {
    return "red";
  }
  if (["SHIPPED", "DRAFT"].includes(value)) {
    return "blue";
  }
  return "gray";
}

/** Humanizes an UPPER_SNAKE status for display, e.g. OUT_OF_STOCK → "Out of stock". */
export function humanizeStatus(status: string): string {
  const lower = status.toLowerCase().replace(/_/g, " ");
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
