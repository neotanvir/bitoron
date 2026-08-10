"use client";

import { useState } from "react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import { formatDateTime } from "@/lib/admin";
import { getAuditLogAction, type AuditLogRow } from "@/app/actions/admin/auditLogActions";

interface AuditLogViewerProps {
  initialRows?: AuditLogRow[];
}

const PAGE_SIZE = 50;

function formatDetails(details: Record<string, unknown> | null): string {
  if (!details) return "—";
  try {
    return JSON.stringify(details);
  } catch {
    return "—";
  }
}

/**
 * Read-only viewer over `AuditLog` — the table has been written pervasively
 * across the codebase (role changes, suspensions, financial approvals,
 * catalog/coupon/settings edits, ...) but had no UI at all before Phase 3A.
 * ADMIN/SUPER_ADMIN only, enforced server-side in `getAuditLogAction`.
 */
export default function AuditLogViewer({ initialRows = [] }: AuditLogViewerProps) {
  const [rows, setRows] = useState<AuditLogRow[]>(initialRows);
  const [actionFilter, setActionFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(initialRows.length === PAGE_SIZE);

  async function runQuery(nextPage: number, replace: boolean) {
    setLoading(true);
    setError(null);
    const result = await getAuditLogAction({
      action: actionFilter.trim() || undefined,
      targetType: targetTypeFilter.trim() || undefined,
      page: nextPage,
      pageSize: PAGE_SIZE,
    });
    setLoading(false);

    if (!result.success) {
      setError(result.error ?? "Failed to load audit log.");
      return;
    }
    setRows((prev) => (replace ? result.rows : [...prev, ...result.rows]));
    setHasMore(result.rows.length === PAGE_SIZE);
    setPage(nextPage);
  }

  function applyFilters() {
    runQuery(1, true);
  }

  const columns: Column<AuditLogRow>[] = [
    { header: "When", cell: (r) => formatDateTime(new Date(r.createdAt)) },
    { header: "Actor", cell: (r) => r.actorLabel },
    { header: "Action", cell: (r) => <span className="font-mono text-xs">{r.action}</span> },
    {
      header: "Target",
      hideOnMobile: true,
      cell: (r) => (r.targetType ? `${r.targetType}${r.targetId ? `:${r.targetId.slice(0, 10)}…` : ""}` : "—"),
    },
    {
      header: "Details",
      hideOnMobile: true,
      cell: (r) => <span className="text-xs text-ink-500">{formatDetails(r.details)}</span>,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={actionFilter}
          onChange={(event) => setActionFilter(event.target.value)}
          placeholder="Filter by action (e.g. ROLE_CHANGED)"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-72"
        />
        <input
          type="text"
          value={targetTypeFilter}
          onChange={(event) => setTargetTypeFilter(event.target.value)}
          placeholder="Filter by target type (e.g. Order, User)"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-72"
        />
        <button
          type="button"
          onClick={applyFilters}
          disabled={loading}
          className="h-10 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Filter"}
        </button>
      </div>

      {error && <p className="text-xs font-medium text-accent-500">{error}</p>}

      <DataTable columns={columns} rows={rows} getRowId={(r) => r.id} emptyTitle="No audit log entries found" />

      {hasMore && (
        <button
          type="button"
          onClick={() => runQuery(page + 1, false)}
          disabled={loading}
          className="self-center rounded-full border border-gray-200 px-4 py-2 text-xs font-semibold text-ink-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
