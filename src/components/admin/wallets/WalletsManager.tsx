"use client";

import { useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable from "@/components/admin/DataTable";
import Button from "@/components/ui/Button";
import Modal from "@/components/admin/Modal";
import TextField from "@/components/ui/TextField";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { useCommissionRules, useResellers, useWalletTransactions } from "@/lib/admin/store/hooks";
import { useAdminService } from "@/lib/admin/store/service";

export default function WalletsManager() {
  const resellers = useResellers();
  const commissionRules = useCommissionRules();
  const walletTransactions = useWalletTransactions();
  const service = useAdminService();

  const [activeTab, setActiveTab] = useState<"WALLETS" | "RULES" | "LEDGER">("WALLETS");

  // Rule Form Modal State
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleType, setRuleType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [ruleValue, setRuleValue] = useState<number>(15);
  const targetType = "GLOBAL";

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

  function handleCreateRule() {
    if (!ruleName.trim()) return;
    service.commissionRules.create({
      name: ruleName.trim(),
      type: ruleType,
      value: Number(ruleValue),
      targetType,
      targetId: null,
      active: true,
    });
    setRuleModalOpen(false);
    setRuleName("");
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Reseller Wallets & Commission Engine"
        description="Monitor reseller earnings, pending delivery settlements, commission rules, and immutable transaction ledgers."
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
          <p className="mt-1 text-xs text-ink-500">Total commission earned since launch</p>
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
            onClick={() => setActiveTab("RULES")}
            className={`pb-3 text-sm font-semibold transition-colors border-b-2 ${
              activeTab === "RULES"
                ? "border-primary-600 text-primary-600"
                : "border-transparent text-ink-500 hover:text-ink-900"
            }`}
          >
            Commission Rules ({commissionRules.length})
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

        {activeTab === "RULES" && (
          <Button onClick={() => setRuleModalOpen(true)}>
            + New Rule
          </Button>
        )}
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
                  <span className="block text-[11px] text-ink-400">Code: {r.referralCode}</span>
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

      {/* COMMISSION RULES TAB */}
      {activeTab === "RULES" && (
        <DataTable
          columns={[
            { header: "Rule Name", cell: (r) => <span className="font-semibold text-ink-900">{r.name}</span> },
            { header: "Commission", cell: (r) => <span className="font-bold text-ink-900">{r.type === "PERCENTAGE" ? `${r.value}%` : formatTaka(r.value)}</span> },
            { header: "Target Scope", cell: (r) => <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-ink-700">{r.targetType}</span> },
            { header: "Created Date", hideOnMobile: true, cell: (r) => formatDate(new Date(r.createdAt)) },
            {
              header: "Actions",
              align: "right",
              cell: (r) => (
                <button
                  type="button"
                  onClick={() => service.commissionRules.remove(r.id)}
                  className="text-xs font-semibold text-accent-500 hover:underline"
                >
                  Delete
                </button>
              ),
            },
          ]}
          rows={commissionRules}
          getRowId={(r) => r.id}
          emptyTitle="No commission rules configured"
        />
      )}

      {/* TRANSACTION LEDGER TAB */}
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

      {/* New Rule Modal */}
      {ruleModalOpen && (
        <Modal
          open
          onClose={() => setRuleModalOpen(false)}
          title="Create Commission Rule"
          description="Set global, category, or product commission overrides."
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRuleModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateRule}>Create Rule</Button>
            </div>
          }
        >
          <div className="flex flex-col gap-4">
            <TextField
              label="Rule Name"
              value={ruleName}
              onChange={setRuleName}
              placeholder="e.g. Festival 20% Boost"
              required
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-ink-800">Rule Type</label>
                <select
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as "PERCENTAGE" | "FIXED")}
                  className="h-11 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed Amount (৳)</option>
                </select>
              </div>
              <TextField
                label="Commission Value"
                type="number"
                value={ruleValue.toString()}
                onChange={(val) => setRuleValue(Number(val))}
                required
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
