"use client";

import { useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable from "@/components/admin/DataTable";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import type {
  AdminWalletRow,
  AdminWalletTransactionRow,
} from "@/app/actions/admin/financeActions";

interface WalletsManagerProps {
  initialWallets?: AdminWalletRow[];
  initialTransactions?: AdminWalletTransactionRow[];
}

export default function WalletsManager({
  initialWallets = [],
  initialTransactions = [],
}: WalletsManagerProps) {
  const [activeTab, setActiveTab] = useState<"WALLETS" | "LEDGER">("WALLETS");

  const totalAvailableBalance = useMemo(
    () => initialWallets.reduce((sum, w) => sum + (w.availableBalance || 0), 0),
    [initialWallets],
  );

  const totalHeldBalance = useMemo(
    () => initialWallets.reduce((sum, w) => sum + (w.heldBalance || 0), 0),
    [initialWallets],
  );

  const totalLifetimeWithdrawn = useMemo(
    () => initialWallets.reduce((sum, w) => sum + (w.totalWithdrawn || 0), 0),
    [initialWallets],
  );

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Reseller Wallets & Earnings"
        description="Monitor reseller earnings, pending delivery settlements, and immutable transaction ledgers."
      />

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Available Balance</p>
          <p className="mt-1 text-2xl font-extrabold text-ink-900">{formatTaka(totalAvailableBalance)}</p>
          <p className="mt-1 text-xs text-ink-500">Withdrawable across all active resellers</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Held Balance</p>
          <p className="mt-1 text-2xl font-extrabold text-accent-500">{formatTaka(totalHeldBalance)}</p>
          <p className="mt-1 text-xs text-ink-500">Held pending order delivery settlement</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Lifetime Withdrawn</p>
          <p className="mt-1 text-2xl font-extrabold text-success-600">{formatTaka(totalLifetimeWithdrawn)}</p>
          <p className="mt-1 text-xs text-ink-500">Total paid out to resellers since launch</p>
        </div>
      </div>

      {/* Tab Controls */}
      <div className="flex items-center justify-between border-b border-gray-200">
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("WALLETS")}
            className={`pb-3 text-sm font-semibold transition-colors border-b-2 ${
              activeTab === "WALLETS"
                ? "border-primary-600 text-primary-600"
                : "border-transparent text-ink-500 hover:text-ink-900"
            }`}
          >
            Reseller Wallets ({initialWallets.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("LEDGER")}
            className={`pb-3 text-sm font-semibold transition-colors border-b-2 ${
              activeTab === "LEDGER"
                ? "border-primary-600 text-primary-600"
                : "border-transparent text-ink-500 hover:text-ink-900"
            }`}
          >
            Transaction Ledger ({initialTransactions.length})
          </button>
        </div>
      </div>

      {/* WALLETS TAB */}
      {activeTab === "WALLETS" && (
        <DataTable
          columns={[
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
              header: "Status",
              cell: (w) => (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-ink-600">
                  {w.resellerStatus}
                </span>
              ),
            },
            {
              header: "Available Balance",
              align: "right",
              cell: (w) => (
                <span className="font-bold text-success-600">{formatTaka(w.availableBalance)}</span>
              ),
            },
            {
              header: "Held Balance",
              align: "right",
              cell: (w) => (
                <span className="font-semibold text-accent-500">{formatTaka(w.heldBalance)}</span>
              ),
            },
            {
              header: "Total Withdrawn",
              align: "right",
              hideOnMobile: true,
              cell: (w) => formatTaka(w.totalWithdrawn),
            },
          ]}
          rows={initialWallets}
          getRowId={(w) => w.walletId}
          emptyTitle="No reseller wallets found"
        />
      )}

      {/* LEDGER TAB */}
      {activeTab === "LEDGER" && (
        <DataTable
          columns={[
            {
              header: "Transaction ID",
              cell: (t) => (
                <span className="font-mono text-xs text-ink-600">{t.id.slice(0, 12)}…</span>
              ),
            },
            {
              header: "Reseller",
              cell: (t) => <span className="font-medium text-ink-900">{t.resellerName}</span>,
            },
            { header: "Type", cell: (t) => <span className="text-xs uppercase text-ink-600">{t.type}</span> },
            {
              header: "Description",
              cell: (t) => (
                <span className="text-xs text-ink-800">{t.description ?? t.remarks ?? "—"}</span>
              ),
            },
            {
              header: "Amount",
              align: "right",
              cell: (t) => (
                <span className="font-bold text-ink-900">{formatTaka(t.amount)}</span>
              ),
            },
            {
              header: "Date",
              align: "right",
              hideOnMobile: true,
              cell: (t) => formatDate(new Date(t.createdAt)),
            },
          ]}
          rows={initialTransactions}
          getRowId={(t) => t.id}
          emptyTitle="No transaction records found"
        />
      )}
    </div>
  );
}
