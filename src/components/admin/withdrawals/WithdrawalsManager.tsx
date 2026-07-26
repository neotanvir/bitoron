"use client";

import { useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import FilterBar, { FilterSelect } from "@/components/admin/FilterBar";
import SearchBar from "@/components/admin/SearchBar";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import Button from "@/components/ui/Button";
import Modal from "@/components/admin/Modal";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { useWithdrawals } from "@/lib/admin/store/hooks";
import { useAdminService } from "@/lib/admin/store/service";
import type { WithdrawalRequest } from "@/lib/admin/store/types";

export default function WithdrawalsManager() {
  const withdrawals = useWithdrawals();
  const service = useAdminService();

  const search: string = "";
  const statusFilter = "ALL";
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<WithdrawalRequest | null>(null);
  const [actionModal, setActionModal] = useState<"APPROVE" | "REJECT" | null>(null);
  const [notes, setNotes] = useState("");

  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      const matchesSearch =
        search === "" ||
        w.resellerName.toLowerCase().includes(search.toLowerCase()) ||
        w.accountDetails.toLowerCase().includes(search.toLowerCase()) ||
        w.id.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || w.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [withdrawals, search, statusFilter]);

  function handleActionSubmit() {
    if (!selectedWithdrawal || !actionModal) return;
    if (actionModal === "APPROVE") {
      service.withdrawals.approve(selectedWithdrawal.id, notes);
    } else {
      service.withdrawals.reject(selectedWithdrawal.id, notes);
    }
    setActionModal(null);
    setSelectedWithdrawal(null);
    setNotes("");
  }

  const columns: Column<WithdrawalRequest>[] = [
    {
      header: "Reseller",
      cell: (w) => (
        <div>
          <span className="font-semibold text-ink-900">{w.resellerName}</span>
          <span className="block text-[11px] text-ink-400">ID: {w.resellerId}</span>
        </div>
      ),
    },
    {
      header: "Amount",
      align: "right",
      cell: (w) => <span className="font-bold text-ink-900">{formatTaka(w.amount)}</span>,
    },
    {
      header: "Payment Method",
      hideOnMobile: true,
      cell: (w) => (
        <div>
          <span className="font-medium text-ink-800">{w.paymentMethod}</span>
          <span className="block text-xs text-ink-500">{w.accountDetails}</span>
        </div>
      ),
    },
    {
      header: "Requested Date",
      hideOnMobile: true,
      cell: (w) => formatDate(new Date(w.createdAt)),
    },
    {
      header: "Status",
      cell: (w) => <Badge tone={statusTone(w.status)}>{humanizeStatus(w.status)}</Badge>,
    },
    {
      header: "Actions",
      align: "right",
      cell: (w) => (
        <div className="flex items-center justify-end gap-2">
          {w.status === "PENDING" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedWithdrawal(w);
                  setActionModal("APPROVE");
                  setNotes("");
                }}
                className="rounded-lg bg-success-500/10 px-2.5 py-1 text-xs font-semibold text-success-600 hover:bg-success-500/20"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedWithdrawal(w);
                  setActionModal("REJECT");
                  setNotes("");
                }}
                className="rounded-lg bg-accent-500/10 px-2.5 py-1 text-xs font-semibold text-accent-500 hover:bg-accent-500/20"
              >
                Reject
              </button>
            </>
          ) : (
            <span className="text-xs text-ink-400">{w.notes || "Completed"}</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <AdminPageHeader
        title="Withdrawal Requests"
        description="Review and process reseller wallet payout requests."
      />

      <FilterBar search={<SearchBar placeholder="Search reseller or account..." />}>
        <FilterSelect
          label="Status"
          options={["PENDING", "PAID", "REJECTED"]}
        />
      </FilterBar>

      <DataTable
        columns={columns}
        rows={filteredWithdrawals}
        getRowId={(w) => w.id}
        emptyTitle="No withdrawal requests found"
      />

      {/* Approve / Reject Modal */}
      {actionModal && selectedWithdrawal && (
        <Modal
          open
          onClose={() => setActionModal(null)}
          title={`${actionModal === "APPROVE" ? "Approve" : "Reject"} Payout Request`}
          description={`Reseller: ${selectedWithdrawal.resellerName} · Amount: ${formatTaka(selectedWithdrawal.amount)}`}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setActionModal(null)}>
                Cancel
              </Button>
              <Button
                variant={actionModal === "APPROVE" ? "primary" : "outline"}
                onClick={handleActionSubmit}
              >
                Confirm {actionModal === "APPROVE" ? "Approve" : "Reject"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="rounded-xl bg-gray-50 p-3 text-xs text-ink-700">
              <p><strong>Payout Method:</strong> {selectedWithdrawal.paymentMethod}</p>
              <p><strong>Account Number:</strong> {selectedWithdrawal.accountDetails}</p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="payout-notes" className="text-xs font-semibold text-ink-800">
                Admin Notes (optional)
              </label>
              <textarea
                id="payout-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  actionModal === "APPROVE"
                    ? "Enter transaction reference (e.g. bKash TxID 8X90A)..."
                    : "Enter reason for rejection..."
                }
                rows={3}
                className="w-full rounded-xl border border-gray-200 p-2.5 text-xs text-ink-900 focus:outline-none focus:ring-2 focus:ring-primary-600"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
