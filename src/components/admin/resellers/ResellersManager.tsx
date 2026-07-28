"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import ActionMenu from "@/components/admin/ActionMenu";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ResellerStatusBadge from "@/components/admin/resellers/ResellerStatusBadge";
import ResellerFormModal from "@/components/admin/resellers/ResellerFormModal";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { useAdminService, useResellers } from "@/lib/admin/store";
import type { AdminReseller, ResellerStatus } from "@/lib/admin/store";

const PAGE_SIZE = 8;

const STATUS_FILTERS: ("" | ResellerStatus)[] = ["", "PENDING", "ACTIVE", "SUSPENDED"];

type SortKey = "createdAt" | "totalEarnings" | "walletBalance";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "createdAt", label: "Newest" },
  { value: "totalEarnings", label: "Earnings" },
  { value: "walletBalance", label: "Wallet" },
];

const selectClass =
  "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

/** Formats a commission value depending on its type. */
function formatCommission(reseller: AdminReseller): string {
  if (reseller.commissionValue === undefined || reseller.commissionValue === null) {
    return "N/A";
  }
  return reseller.commissionType === "PERCENTAGE"
    ? `${reseller.commissionValue}%`
    : formatTaka(reseller.commissionValue);
}

/**
 * Client-side reseller list with search (name/phone), status filter, sorting
 * (created/earnings/wallet), and pagination. Reads from the shared admin store
 * and mutates via the admin service — the same pattern as Orders/Products.
 */
export default function ResellersManager() {
  const resellers = useResellers();
  const service = useAdminService();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | ResellerStatus>("");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminReseller | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminReseller | null>(null);

  const rows = useMemo(() => {
    const list = Array.isArray(resellers) ? resellers : [];
    const query = search.trim().toLowerCase();
    return [...list]
      .filter((reseller) => {
        if (!reseller) return false;
        if (statusFilter && reseller.status !== statusFilter) return false;
        if (query) {
          const haystack = `${reseller.fullName ?? ""} ${reseller.phone ?? ""} ${reseller.email ?? ""}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === "createdAt") {
          const dateA = a?.createdAt ?? "";
          const dateB = b?.createdAt ?? "";
          return dateB.localeCompare(dateA);
        }
        const valA = a?.[sortKey] ?? 0;
        const valB = b?.[sortKey] ?? 0;
        return valB - valA;
      });
  }, [resellers, search, statusFilter, sortKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(reseller: AdminReseller) {
    setEditing(reseller);
    setFormOpen(true);
  }

  const columns: Column<AdminReseller>[] = [
    {
      header: "Name",
      cell: (reseller) => (
        <button
          type="button"
          onClick={() => openEdit(reseller)}
          className="text-left font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <p className="truncate font-medium text-ink-900">{reseller.fullName || "Unnamed Reseller"}</p>
          <p className="text-xs text-ink-400">{reseller.email || "No email"}</p>
        </button>
      ),
    },
    { header: "Phone", hideOnMobile: true, cell: (r) => r.phone || "—" },
    { header: "Status", cell: (r) => <ResellerStatusBadge status={r.status} /> },
    {
      header: "Commission",
      align: "right",
      hideOnMobile: true,
      cell: (r) => <span className="text-ink-700">{formatCommission(r)}</span>,
    },
    {
      header: "Wallet",
      align: "right",
      cell: (r) => <span className="font-medium text-ink-900">{formatTaka(r.walletBalance ?? 0)}</span>,
    },
    {
      header: "Sales",
      align: "right",
      hideOnMobile: true,
      cell: (r) => formatTaka(r.totalSales ?? 0),
    },
    {
      header: "Earnings",
      align: "right",
      hideOnMobile: true,
      cell: (r) => <span className="text-success-600">{formatTaka(r.totalEarnings ?? 0)}</span>,
    },
    {
      header: "Created",
      hideOnMobile: true,
      cell: (r) => (r.createdAt ? formatDate(new Date(r.createdAt)) : "—"),
    },
    {
      header: "",
      align: "right",
      cell: (reseller) => (
        <ActionMenu
          items={[
            { label: "Edit", onSelect: () => openEdit(reseller) },
            { label: "Delete", danger: true, onSelect: () => setDeleteTarget(reseller) },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search by name, phone, or email…"
          aria-label="Search resellers"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:max-w-xs"
        />
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as "" | ResellerStatus);
              setPage(1);
            }}
            aria-label="Filter by status"
            className={selectClass}
          >
            {STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {status === "" ? "All statuses" : status.charAt(0) + status.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value as SortKey)}
            aria-label="Sort resellers"
            className={selectClass}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Add reseller</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(reseller) => reseller.id}
        emptyTitle="No resellers found"
        emptyDescription="Try adjusting your search or filters."
      />

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-ink-500">
            Page {currentPage} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              aria-label="Previous page"
              className="flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              aria-label="Next page"
              className="flex size-9 items-center justify-center rounded-lg border border-gray-200 text-ink-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {formOpen && (
        <ResellerFormModal
          key={editing?.id ?? "new"}
          reseller={editing}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete ${deleteTarget.fullName}?` : ""}
        description="This permanently removes the reseller from the mock data."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteTarget) service.resellers.remove(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
