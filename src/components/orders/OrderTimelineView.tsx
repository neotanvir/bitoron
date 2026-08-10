"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import Badge, { statusTone } from "@/components/admin/Badge";
import { formatDateTime, humanizeOrderStatus } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/admin/rbac";
import { getOrderTimelineAction, type OrderTimelineEntry } from "@/app/actions/orders/orderTimelineActions";

interface OrderTimelineViewProps {
  orderId: string;
}

/**
 * The real order history — every `OrderTimeline` row for this order,
 * database-sourced (Phase 3A), replacing the previous static 5-step
 * position indicator. Keeps the same status-pill visual language
 * (`statusTone`/`humanizeOrderStatus`) the old tracker used, now applied to
 * actual events instead of a synthetic position calculation.
 */
export default function OrderTimelineView({ orderId }: OrderTimelineViewProps) {
  const [entries, setEntries] = useState<OrderTimelineEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setEntries(null);
    setError(null);
    getOrderTimelineAction(orderId).then((result) => {
      if (!active) return;
      if (!result.success) {
        setError(result.error ?? "Failed to load order timeline.");
        return;
      }
      setEntries(result.entries);
    });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (error) {
    return <p className="text-xs font-medium text-accent-500">{error}</p>;
  }

  if (entries === null) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-ink-400">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Loading timeline…
      </div>
    );
  }

  if (entries.length === 0) {
    return <p className="text-xs text-ink-400">No timeline events recorded for this order.</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {entries.map((entry) => (
        <li key={entry.id} className="flex gap-3 border-l-2 border-gray-100 pl-3">
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(entry.status)}>{humanizeOrderStatus(entry.status)}</Badge>
              <span className="text-xs font-semibold text-ink-900">{entry.title}</span>
            </div>
            {entry.description && <p className="text-xs text-ink-500">{entry.description}</p>}
            <p className="text-[11px] text-ink-400">
              {formatDateTime(new Date(entry.createdAt))}
              {" · "}
              {entry.createdByName
                ? `${entry.createdByName}${entry.createdByRole ? ` (${ROLE_LABELS[entry.createdByRole]})` : ""}`
                : "System"}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
