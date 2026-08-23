"use client";

import { useMemo, useState, useTransition } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable, { type Column } from "@/components/admin/DataTable";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import Button from "@/components/ui/Button";
import Modal from "@/components/admin/Modal";
import { formatTaka } from "@/lib/format";
import { formatDate, formatDateTime } from "@/lib/admin";
import {
  approveWithdrawalAction,
  rejectWithdrawalAction,
  type AdminWithdrawalRow,
} from "@/app/actions/admin/financeActions";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";

interface WithdrawalsManagerProps {
  initialWithdrawals?: AdminWithdrawalRow[];
}

export default function WithdrawalsManager({
  initialWithdrawals = [],
}: WithdrawalsManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { success, error } = useToast();

  const [withdrawals, setWithdrawals] = useState<AdminWithdrawalRow[]>(initialWithdrawals);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<AdminWithdrawalRow | null>(null);
  const [actionModal, setActionModal] = useState<"APPROVE" | "REJECT" | null>(null);
  const [notes, setNotes] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      const matchesSearch =
        search === "" ||
        w.resellerName.toLowerCase().includes(search.toLowerCase()) ||
        w.accountNumber.toLowerCase().includes(search.toLowerCase()) ||
        w.id.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || w.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [withdrawals, search, statusFilter]);

  function openAction(withdrawal: AdminWithdrawalRow, type: "APPROVE" | "REJECT") {
    setSelectedWithdrawal(withdrawal);
    setActionModal(type);
    setNotes("");
    setActionError(null);
  }

  function handleActionSubmit() {
    if (!selectedWithdrawal || !actionModal) return;
    setActionError(null);

    const actionType = actionModal;

    startTransition(async () => {
      let result: { success: boolean; error?: string };

      if (actionType === "APPROVE") {
        result = await approveWithdrawalAction({
          withdrawalId: selectedWithdrawal.id,
          notes,
        });
      } else {
        result = await rejectWithdrawalAction({
          withdrawalId: selectedWithdrawal.id,
          reason: notes,
        });
      }

      if (!result.success) {
        const errMsg = result.error ?? "Action failed.";
        setActionError(errMsg);
        error(errMsg);
        return;
      }

      // Optimistically update local state; server revalidation will sync on next nav
      const newStatus = actionType === "APPROVE" ? "Paid" : "Rejected";
      setWithdrawals((prev) =>
        prev.map((w) =>
          w.id === selectedWithdrawal.id
            ? { ...w, status: newStatus, remarks: notes || w.remarks }
            : w,
        ),
      );

      success(
        actionType === "APPROVE"
          ? "Withdrawal request approved successfully"
          : "Withdrawal request rejected successfully"
      );

      setActionModal(null);
      setSelectedWithdrawal(null);
      setNotes("");
      router.refresh();
    });
  }

  const columns: Column<AdminWithdrawalRow>[] = [
    {
      header: "Reseller",
      cell: (w) => (
        <div>
          <span className="font-semibold text-ink-900">{w.resellerName}</span>
          <span className="block text-[11px] text-ink-400">
            Code: {w.resellerCode ?? "—"}
          </span>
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
      cell: (w) => {
        const details = w.paymentDetails;
        if (details?.bankName) {
          return (
            <div>
              <span className="font-semibold text-ink-900">{details.bankName}</span>
              <span className="block text-xs text-ink-700">Acc: {details.accountNumber} ({details.accountHolderName})</span>
              <span className="block text-[11px] text-ink-500">Branch: {details.branchName}{details.routingNumber ? ` · Routing: ${details.routingNumber}` : ""}</span>
            </div>
          );
        }
        if (details?.mobileNumber) {
          return (
            <div>
              <span className="font-semibold text-ink-900">{details.provider || w.paymentMethod} ({details.accountType || "Personal"})</span>
              <span className="block text-xs text-ink-600">{details.mobileNumber}</span>
            </div>
          );
        }
        return (
          <div>
            <span className="font-medium text-ink-800">{w.paymentMethod}</span>
            <span className="block text-xs text-ink-500">{w.accountNumber}</span>
          </div>
        );
      },
    },
    {
      header: "Requested Date",
      hideOnMobile: true,
      cell: (w) => formatDate(new Date(w.requestedAt)),
    },
    {
      header: "Processed Date",
      hideOnMobile: true,
      cell: (w) => (w.processedAt ? formatDateTime(new Date(w.processedAt)) : "—"),
    },
    {
      header: "Status",
      cell: (w) => (
        <div className="flex flex-col gap-1">
          <Badge tone={statusTone(w.status)}>{humanizeStatus(w.status)}</Badge>
          {w.isEarlySettlement && (
            <Badge tone="info" size="sm">Early Settlement</Badge>
          )}
        </div>
      ),
    },
    {
      header: "Actions",
      align: "right",
      cell: (w) => (
        <div className="flex items-center justify-end gap-2">
          {w.status === "Pending" ? (
            <>
              <button
                type="button"
                onClick={() => openAction(w, "APPROVE")}
                className="rounded-lg bg-success-500/10 px-2.5 py-1 text-xs font-semibold text-success-600 hover:bg-success-500/20"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => openAction(w, "REJECT")}
                className="rounded-lg bg-accent-500/10 px-2.5 py-1 text-xs font-semibold text-accent-500 hover:bg-accent-500/20"
              >
                Reject
              </button>
            </>
          ) : (
            <span className="text-xs text-ink-400">{w.remarks || w.status}</span>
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reseller or account…"
          aria-label="Search withdrawals"
          className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 sm:w-64"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-gray-200 bg-white px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <option value="ALL">All statuses</option>
          <option value="Pending">Pending</option>
          <option value="Paid">Paid</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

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
                disabled={isPending}
              >
                {isPending
                  ? "Processing…"
                  : `Confirm ${actionModal === "APPROVE" ? "Approve" : "Reject"}`}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            {actionError && (
              <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
                {actionError}
              </div>
            )}
            <div className="rounded-xl bg-gray-50 p-3 text-xs text-ink-700 flex flex-col gap-1">
              <p><strong>Payout Method:</strong> {selectedWithdrawal.paymentDetails?.provider || selectedWithdrawal.paymentMethod}</p>
              {selectedWithdrawal.paymentDetails?.bankName ? (
                <>
                  <p><strong>Bank Name:</strong> {selectedWithdrawal.paymentDetails.bankName}</p>
                  <p><strong>Account Holder Name:</strong> {selectedWithdrawal.paymentDetails.accountHolderName}</p>
                  <p><strong>Account Number:</strong> {selectedWithdrawal.paymentDetails.accountNumber}</p>
                  <p><strong>Branch:</strong> {selectedWithdrawal.paymentDetails.branchName}</p>
                  {selectedWithdrawal.paymentDetails.routingNumber && (
                    <p><strong>Routing Number:</strong> {selectedWithdrawal.paymentDetails.routingNumber}</p>
                  )}
                </>
              ) : selectedWithdrawal.paymentDetails?.mobileNumber ? (
                <>
                  <p><strong>Mobile Number:</strong> {selectedWithdrawal.paymentDetails.mobileNumber}</p>
                  <p><strong>Account Type:</strong> {selectedWithdrawal.paymentDetails.accountType || "Personal"}</p>
                </>
              ) : (
                <p><strong>Account Details:</strong> {selectedWithdrawal.accountNumber}</p>
              )}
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
