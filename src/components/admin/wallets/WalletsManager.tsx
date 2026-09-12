"use client";

import { useMemo, useState, useTransition } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DataTable from "@/components/admin/DataTable";
import Modal from "@/components/admin/Modal";
import ActionMenu from "@/components/admin/ActionMenu";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import Badge, { statusTone, humanizeStatus } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate, formatDateTime } from "@/lib/admin";
import {
  addWalletBalanceAction,
  getAdminWalletsAction,
  getAdminWalletTransactionsAction,
  releaseMaturedResellerProfitAction,
  type AdminWalletRow,
  type AdminWalletTransactionRow,
} from "@/app/actions/admin/financeActions";
import { useToast } from "@/components/ui/ToastProvider";
import { manualCreditReference } from "@/lib/finance/manualCredit";
import { createId } from "@/lib/admin/store/ids";

interface WalletsManagerProps {
  initialWallets?: AdminWalletRow[];
  initialTransactions?: AdminWalletTransactionRow[];
}

export default function WalletsManager({
  initialWallets = [],
  initialTransactions = [],
}: WalletsManagerProps) {
  const [activeTab, setActiveTab] = useState<"WALLETS" | "LEDGER">("WALLETS");
  const [wallets, setWallets] = useState(initialWallets);
  const [transactions, setTransactions] = useState(initialTransactions);
  const [addBalanceTarget, setAddBalanceTarget] = useState<AdminWalletRow | null>(null);
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");
  // One idempotency intent per modal-open: a retried submission of the same
  // top-up (e.g. after an error) is a server-side no-op replay, not a second
  // credit — see lib/finance/manualCredit.ts.
  const [creditIntentId, setCreditIntentId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isReleasing, setIsReleasing] = useState(false);
  const { success, error } = useToast();

  async function refresh() {
    const [walletsRes, txRes] = await Promise.all([
      getAdminWalletsAction(),
      getAdminWalletTransactionsAction(),
    ]);
    if (walletsRes.success) setWallets(walletsRes.wallets);
    if (txRes.success) setTransactions(txRes.transactions);
  }

  function openAddBalance(wallet: AdminWalletRow) {
    setAddBalanceTarget(wallet);
    setAmount("");
    setRemarks("");
    setCreditIntentId(createId("credit"));
    setFormError(null);
  }

  function submitAddBalance() {
    if (!addBalanceTarget) return;
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFormError("Enter an amount greater than 0.");
      return;
    }

    startTransition(async () => {
      const result = await addWalletBalanceAction({
        walletId: addBalanceTarget.walletId,
        amount: parsed,
        remarks: remarks.trim() || undefined,
        reference: creditIntentId
          ? manualCreditReference(addBalanceTarget.walletId, creditIntentId, parsed)
          : undefined,
      });
      if (!result.success) {
        setFormError(result.error ?? "Failed to add balance.");
        error(result.error ?? "Failed to add balance.");
        return;
      }
      success(`Added ${formatTaka(parsed)} to ${addBalanceTarget.resellerName}'s wallet`);
      setAddBalanceTarget(null);
      setCreditIntentId(null);
      await refresh();
    });
  }

  const totalAvailableBalance = useMemo(
    () => wallets.reduce((sum, w) => sum + (w.availableBalance || 0), 0),
    [wallets],
  );

  const totalHeldBalance = useMemo(
    () => wallets.reduce((sum, w) => sum + (w.heldBalance || 0), 0),
    [wallets],
  );

  const totalLifetimeWithdrawn = useMemo(
    () => wallets.reduce((sum, w) => sum + (w.totalWithdrawn || 0), 0),
    [wallets],
  );

  const totalPendingProfit = useMemo(
    () => wallets.reduce((sum, w) => sum + (w.pendingProfit || 0), 0),
    [wallets],
  );

  async function handleReleaseMaturedProfit() {
    setIsReleasing(true);
    const result = await releaseMaturedResellerProfitAction();
    setIsReleasing(false);

    if (!result.success) {
      error(result.error ?? "Failed to release matured profit.");
      return;
    }
    if (result.releasedCount === 0) {
      success("No profit entries have matured yet.");
    } else {
      success(`Released ${formatTaka(result.totalAmount)} across ${result.releasedCount} order(s).`);
    }
    await refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Reseller Wallets & Earnings"
        description="Monitor reseller earnings, pending delivery settlements, and immutable transaction ledgers."
        action={
          <Button onClick={handleReleaseMaturedProfit} disabled={isReleasing} variant="secondary">
            {isReleasing ? "Releasing…" : "Release Matured Profits"}
          </Button>
        }
      />

      {/* Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Pending Profit</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">{formatTaka(totalPendingProfit)}</p>
          <p className="mt-1 text-xs text-ink-500">Accrued on delivery, not yet released to available balance</p>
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
            Reseller Wallets ({wallets.length})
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
            Transaction Ledger ({transactions.length})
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
              header: "Pending Profit",
              align: "right",
              hideOnMobile: true,
              cell: (w) => (
                <span className="font-semibold text-amber-600">{formatTaka(w.pendingProfit)}</span>
              ),
            },
            {
              header: "Total Withdrawn",
              align: "right",
              hideOnMobile: true,
              cell: (w) => formatTaka(w.totalWithdrawn),
            },
            {
              header: "",
              align: "right",
              cell: (w) => (
                <ActionMenu
                  items={[{ label: "Add balance", onSelect: () => openAddBalance(w) }]}
                />
              ),
            },
          ]}
          rows={wallets}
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
            { header: "Status", hideOnMobile: true, cell: (t) => <Badge tone={statusTone(t.status)}>{humanizeStatus(t.status)}</Badge> },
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
            {
              header: "Released/Reversed",
              align: "right",
              hideOnMobile: true,
              cell: (t) => (t.resolvedAt ? formatDateTime(new Date(t.resolvedAt)) : "—"),
            },
          ]}
          rows={transactions}
          getRowId={(t) => t.id}
          emptyTitle="No transaction records found"
        />
      )}

      <Modal
        open={addBalanceTarget !== null}
        onClose={() => (isPending ? undefined : setAddBalanceTarget(null))}
        title={addBalanceTarget ? `Add balance — ${addBalanceTarget.resellerName}` : ""}
        description="Credits the reseller's available balance via a ledger entry."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddBalanceTarget(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={submitAddBalance} disabled={isPending}>
              {isPending ? "Adding…" : "Add balance"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
              {formError}
            </p>
          )}
          <TextField
            label="Amount (৳)"
            type="number"
            min={0}
            value={amount}
            onChange={setAmount}
            autoFocus
          />
          <TextField
            label="Remarks (optional)"
            value={remarks}
            onChange={setRemarks}
            placeholder="e.g. Manual top-up per phone request"
          />
        </div>
      </Modal>
    </div>
  );
}
