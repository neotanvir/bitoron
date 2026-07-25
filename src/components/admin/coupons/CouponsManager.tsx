"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import DataTable, { type Column } from "@/components/admin/DataTable";
import ActionMenu from "@/components/admin/ActionMenu";
import Badge from "@/components/admin/Badge";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import CouponFormModal from "@/components/admin/coupons/CouponFormModal";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { useAdminService, useCoupons } from "@/lib/admin/store";
import type { AdminCoupon } from "@/lib/admin/store";

const PAGE_SIZE = 8;

const selectClass =
  "h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

/** Formats a coupon's discount value depending on its type. */
function formatDiscount(coupon: AdminCoupon): string {
  return coupon.type === "PERCENTAGE" ? `${coupon.value}%` : formatTaka(coupon.value);
}

/**
 * Client-side coupon list with search, active/inactive filter, pagination, and
 * full CRUD (create/edit/delete/toggle). Reads from the shared admin store and
 * mutates via the admin service — the same pattern as Orders/Products/Resellers.
 */
export default function CouponsManager() {
  const coupons = useCoupons();
  const service = useAdminService();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">("");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCoupon | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCoupon | null>(null);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...coupons]
      .filter((coupon) => {
        if (statusFilter === "active" && !coupon.active) return false;
        if (statusFilter === "inactive" && coupon.active) return false;
        if (query && !coupon.code.toLowerCase().includes(query)) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [coupons, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(coupon: AdminCoupon) {
    setEditing(coupon);
    setFormOpen(true);
  }

  const columns: Column<AdminCoupon>[] = [
    {
      header: "Code",
      cell: (coupon) => (
        <button
          type="button"
          onClick={() => openEdit(coupon)}
          className="text-left font-mono font-medium text-ink-900 underline-offset-2 hover:text-primary-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          {coupon.code}
        </button>
      ),
    },
    {
      header: "Discount",
      align: "right",
      cell: (coupon) => <span className="text-ink-700">{formatDiscount(coupon)}</span>,
    },
    {
      header: "Min Purchase",
      align: "right",
      hideOnMobile: true,
      cell: (coupon) => (coupon.minPurchase > 0 ? formatTaka(coupon.minPurchase) : "—"),
    },
    {
      header: "Usage",
      hideOnMobile: true,
      cell: (coupon) => (
        <span className="text-xs text-ink-500">
          {coupon.usedCount}
          {coupon.usageLimit > 0 ? ` / ${coupon.usageLimit}` : " / ∞"}
        </span>
      ),
    },
    {
      header: "Expiry",
      hideOnMobile: true,
      cell: (coupon) => (coupon.expiresAt ? formatDate(new Date(coupon.expiresAt)) : "No expiry"),
    },
    {
      header: "Status",
      cell: (coupon) => <Badge tone={coupon.active ? "green" : "gray"}>{coupon.active ? "Active" : "Inactive"}</Badge>,
    },
    {
      header: "",
      align: "right",
      cell: (coupon) => (
        <ActionMenu
          items={[
            { label: "Edit", onSelect: () => openEdit(coupon) },
            {
              label: coupon.active ? "Deactivate" : "Activate",
              onSelect: () => service.coupons.toggle(coupon.id, !coupon.active),
            },
            { label: "Delete", danger: true, onSelect: () => setDeleteTarget(coupon) },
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
          placeholder="Search coupon code…"
          aria-label="Search coupons"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:max-w-xs"
        />
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as "" | "active" | "inactive");
              setPage(1);
            }}
            aria-label="Filter by status"
            className={selectClass}
          >
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">Add coupon</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(coupon) => coupon.id}
        onRowClick={(coupon) => openEdit(coupon)}
        emptyTitle="No coupons found"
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
        <CouponFormModal
          key={editing?.id ?? "new"}
          coupon={editing}
          onClose={() => setFormOpen(false)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete ${deleteTarget.code}?` : ""}
        description="This permanently removes the coupon."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (deleteTarget) service.coupons.remove(deleteTarget.id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
