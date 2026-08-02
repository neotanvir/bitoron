"use client";

import { useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable from "@/components/admin/DataTable";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { useResellers, useWalletTransactions } from "@/lib/admin/store/hooks";

export default function WalletsManager() {
  const resellers = useResellers();
  const walletTransactions = useWalletTransactions();

  const [activeTab, setActiveTab] = useState<"WALLETS" | "LEDGER">("WALLETS");

  const totalWalletBalances = useMemo(
    () => resellers.reduce((sum, r) => sum + (r.walletBalance || 0), 0),
    [resellers],
  );

  const totalPendingBalances = useMemo(
    () => resellers.reduce((sum, r) => sum + (r.pendingBalance || 0), 0),
    [resellers],
  );

  const totalLifetimeEarnings = useMemo(
    () => resellers.reduce((sum, r) => sum + (r.totalEarnings || 0), 0),
    [resellers],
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
          <p className="mt-1 text-2xl font-extrabold text-ink-900">{formatTaka(totalWalletBalances)}</p>
          <p className="mt-1 text-xs text-ink-500">Withdrawable across all active resellers</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Pending Balance</p>
          <p className="mt-1 text-2xl font-extrabold text-accent-500">{formatTaka(totalPendingBalances)}</p>
          <p className="mt-1 text-xs text-ink-500">Held pending order delivery settlement</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Lifetime Earnings Generated</p>
          <p className="mt-1 text-2xl font-extrabold text-success-600">{formatTaka(totalLifetimeEarnings)}</p>
          <p className="mt-1 text-xs text-ink-500">Total profit earned since launch</p>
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
            Reseller Wallets ({resellers.length})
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
            Transaction Ledger ({walletTransactions.length})
          </button>
        </div>

        {false && (<div />)}
      </div>

      {/* WALLETS TAB */}
      {activeTab === "WALLETS" && (
        <DataTable
          columns={[
            {
              header: "Reseller",
              cell: (r) => (
                <div>
                  <span className="font-semibold text-ink-900">{r.fullName}</span>
                  <span className="block text-[11px] text-ink-400">Code: {r.resellerCode}</span>
                </div>
              ),
            },
            { header: "Available Balance", align: "right", cell: (r) => <span className="font-bold text-success-600">{formatTaka(r.walletBalance || 0)}</span> },
            { header: "Pending Settlement", align: "right", cell: (r) => <span className="font-semibold text-accent-500">{formatTaka(r.pendingBalance || 0)}</span> },
            { header: "Lifetime Earnings", align: "right", hideOnMobile: true, cell: (r) => formatTaka(r.totalEarnings || 0) },
            { header: "Total Withdrawn", align: "right", hideOnMobile: true, cell: (r) => formatTaka(r.totalWithdrawn || 0) },
          ]}
          rows={resellers}
          getRowId={(r) => r.id}
          emptyTitle="No reseller wallets found"
        />
      )}

      {/* COMMISSION RULES TAB - removed */}
      {activeTab === "LEDGER" && (
        <DataTable
          columns={[
            { header: "Transaction ID", cell: (t) => <span className="font-mono text-xs text-ink-600">{t.id}</span> },
            { header: "Reseller ID", cell: (t) => <span className="font-medium text-ink-900">{t.resellerId}</span> },
            { header: "Description", cell: (t) => <span className="text-xs text-ink-800">{t.description}</span> },
            { header: "Amount", align: "right", cell: (t) => <span className="font-bold text-ink-900">{formatTaka(t.amount)}</span> },
            { header: "Date", align: "right", hideOnMobile: true, cell: (t) => formatDate(new Date(t.createdAt)) },
          ]}
          rows={walletTransactions}
          getRowId={(t) => t.id}
          emptyTitle="No transaction records found"
        />
      )}
    </div>
  );
}
