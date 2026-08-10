"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import ActionMenu from "@/components/admin/ActionMenu";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import ResellerStatusBadge from "@/components/admin/resellers/ResellerStatusBadge";
import ResellerFormModal from "@/components/admin/resellers/ResellerFormModal";
import { formatTaka } from "@/lib/format";
import { formatDate, formatDateTime } from "@/lib/admin";
import type { ResellerStatus } from "@prisma/client";
import { useToast } from "@/components/ui/ToastProvider";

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

/**
 * Client-side reseller list with search (name/phone), status filter, sorting
 * (created/earnings/wallet), and pagination. Reads from the shared admin store
 * and mutates via the admin service — the same pattern as Orders/Products.
 */
import { getAdminResellersAction, toggleResellerStatusAction, type AdminResellerListItem } from "@/app/actions/admin/resellerAdminActions";

interface ResellersManagerProps {
  initialResellers?: AdminResellerListItem[];
}

export default function ResellersManager({ initialResellers = [] }: ResellersManagerProps) {
  const { success, error } = useToast();
  const [resellers, setResellers] = useState<AdminResellerListItem[]>(initialResellers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | ResellerStatus>("");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminResellerListItem | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AdminResellerListItem | null>(null);

  const refreshData = async () => {
    const res = await getAdminResellersAction({ search, status: statusFilter });
    if (res.success) {
      setResellers(res.resellers);
    }
  };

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

  function openEdit(reseller: AdminResellerListItem) {
    setEditing(reseller);
    setFormOpen(true);
  }

  async function handleToggleStatus(reseller: AdminResellerListItem) {
    const nextStatus: ResellerStatus = reseller.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const res = await toggleResellerStatusAction(reseller.id, nextStatus);
    
    if (res.success) {
      success(`Reseller status updated to ${nextStatus.toLowerCase()} successfully`);
      refreshData();
    } else {
      error(res.error ?? "Failed to update reseller status");
    }
  }

  const columns: Column<AdminResellerListItem>[] = [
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
    { header: "Code", hideOnMobile: true, cell: (r) => r.resellerCode || "—" },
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
      header: "Approved",
      hideOnMobile: true,
      cell: (r) => (r.approvedAt ? formatDateTime(new Date(r.approvedAt)) : "—"),
    },
    {
      header: "",
      align: "right",
      cell: (reseller) => (
        <ActionMenu
          items={[
            { label: "Edit Details", onSelect: () => openEdit(reseller) },
            {
              label: reseller.status === "ACTIVE" ? "Suspend Account" : "Activate Account",
              danger: reseller.status === "ACTIVE",
              onSelect: () => setToggleTarget(reseller),
            },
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
          onSuccess={refreshData}
        />
      )}

      <ConfirmDialog
        open={toggleTarget !== null}
        title={toggleTarget ? `${toggleTarget.status === "ACTIVE" ? "Suspend" : "Activate"} ${toggleTarget.fullName}?` : ""}
        description={`This updates the reseller account status to ${toggleTarget?.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} in PostgreSQL.`}
        confirmLabel={toggleTarget?.status === "ACTIVE" ? "Suspend" : "Activate"}
        danger={toggleTarget?.status === "ACTIVE"}
        onConfirm={async () => {
          if (toggleTarget) {
            await handleToggleStatus(toggleTarget);
          }
          setToggleTarget(null);
        }}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}
