"use client";

import { useMemo, useState } from "react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import Modal from "@/components/admin/Modal";
import DataTable from "@/components/admin/DataTable";
import Badge, { humanizeStatus, statusTone } from "@/components/admin/Badge";
import { formatTaka } from "@/lib/format";
import { formatDate } from "@/lib/admin";
import { useAuth } from "@/components/auth/AuthProvider";
import { Check, Copy, DollarSign, Share2, Wallet, AlertCircle } from "lucide-react";
import type { ResellerDashboardData } from "@/app/actions/reseller/profileActions";

export default function ResellerDashboardClient({
  initialData,
}: {
  initialData: ResellerDashboardData | null;
}) {
  const { user } = useAuth();

  const [copied, setCopied] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState(1000);
  const [paymentMethod, setPaymentMethod] = useState<"BKASH" | "NAGAD" | "BANK">("BKASH");
  const [accountDetails, setAccountDetails] = useState("");

  const hasReseller = initialData?.hasResellerProfile && initialData?.reseller;
  const reseller = initialData?.reseller;
  const wallet = initialData?.wallet;
  const orders = initialData?.orders ?? [];
  const withdrawals = initialData?.withdrawals ?? [];

  const resellerCode = useMemo(() => {
    return reseller?.referralCode || reseller?.referralNumber || reseller?.storeSlug || "UNASSIGNED";
  }, [reseller]);

  const shareLink = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://bitoron.bd";
    return `${origin}/products?ref=${resellerCode}`;
  }, [resellerCode]);

  function handleCopyLink() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleRequestWithdrawal() {
    if (withdrawAmount <= 0 || withdrawAmount > (wallet?.availableBalance || 0)) return;
    if (!accountDetails.trim()) return;

    // Audit Note: Payout request submission is wired to client UI state pending Phase 3.3.
    alert(`Withdrawal request for ${formatTaka(withdrawAmount)} submitted. (Phase 3.3 live action integration pending)`);
    setWithdrawModalOpen(false);
    setAccountDetails("");
  }

  // Unlinked Reseller State
  if (!hasReseller || !reseller) {
    return (
      <div className="py-16 sm:py-24">
        <Container className="max-w-2xl text-center">
          <div className="rounded-3xl border border-gray-200 bg-white p-8 shadow-sm sm:p-12">
            <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <AlertCircle className="size-8" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink-900 sm:text-3xl">
              Reseller Account Not Activated
            </h1>
            <p className="mt-3 text-sm text-ink-600">
              Your logged-in account (<span className="font-semibold text-ink-900">{user?.email || user?.name || "Current User"}</span>) does not have an active reseller profile registered in our system.
            </p>
            <p className="mt-1 text-xs text-ink-400">
              Zero mock reseller data is shown to protect account security and privacy.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button href="/become-a-reseller" size="lg">
                Apply to Become a Reseller
              </Button>
              <Button href="/contact" variant="secondary" size="lg">
                Contact Support
              </Button>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-8">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-primary-600 to-violet-600 p-6 text-white shadow-xl sm:flex-row sm:items-center sm:p-8">
          <div>
            <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white">
              Reseller Partner Portal
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {reseller.fullName || reseller.storeName || "Reseller Partner"}
            </h1>
            <p className="mt-1 text-xs text-primary-100 sm:text-sm">
              Reseller Code: <span className="font-mono font-bold text-white">{resellerCode}</span>
            </p>
          </div>
          <Button onClick={() => setWithdrawModalOpen(true)} variant="secondary" size="lg" className="w-fit shrink-0">
            <Wallet className="size-4 text-primary-600" aria-hidden="true" />
            Request Withdrawal
          </Button>
        </div>

        {/* Metrics Overview — Powered strictly by WalletProjectionService */}
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Available Balance</span>
              <DollarSign className="size-4 text-success-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-success-600">
              {formatTaka(wallet?.availableBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Ready for instant payout</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Pending Settlement</span>
              <Wallet className="size-4 text-accent-500" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-accent-500">
              {formatTaka(wallet?.heldBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Released upon order delivery</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Balance</span>
              <DollarSign className="size-4 text-primary-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(wallet?.totalBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Total ledger balance</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Withdrawn</span>
              <Wallet className="size-4 text-ink-500" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(wallet?.totalWithdrawn || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Paid out to your accounts</p>
          </div>
        </div>

        {/* Shareable Store Link */}
        <div className="rounded-2xl border border-primary-100 bg-primary-50/50 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-ink-900">
                <Share2 className="size-4 text-primary-600" aria-hidden="true" />
                Your Marketing Link
              </h2>
              <p className="text-xs text-ink-600">
                Share this link on Facebook, WhatsApp, or Instagram. Orders placed via your link automatically attribute profit to your wallet.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareLink}
                className="h-10 w-full min-w-[240px] rounded-xl border border-primary-200 bg-white px-3 font-mono text-xs text-ink-800"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-primary-600 px-4 text-xs font-bold text-white transition hover:bg-primary-700"
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? "Copied!" : "Copy Link"}
              </button>
            </div>
          </div>
        </div>

        {/* Tables: Real Attributed Orders & Withdrawal History */}
        <div className="grid gap-8 lg:grid-cols-2">
          {/* Attributed Orders */}
          <div className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink-900">Attributed Sales & Orders</h2>
            <DataTable
              columns={[
                { header: "Order", cell: (o) => <span className="font-mono text-xs text-ink-900">{o.orderNumber}</span> },
                { header: "Customer", cell: (o) => o.customerName },
                { header: "Status", cell: (o) => <Badge tone={statusTone(o.status)}>{humanizeStatus(o.status)}</Badge> },
                { header: "Date", align: "right", cell: (o) => formatDate(new Date(o.createdAt)) },
              ]}
              rows={orders}
              getRowId={(o) => o.id}
              emptyTitle="No attributed orders yet"
              emptyDescription="Orders attributed to your reseller code will appear here."
            />
          </div>

          {/* Withdrawal History */}
          <div className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink-900">Withdrawal History</h2>
            <DataTable
              columns={[
                { header: "Amount", cell: (w) => <span className="font-bold text-ink-900">{formatTaka(w.amount)}</span> },
                { header: "Method", cell: (w) => `${w.paymentMethod} (${w.accountNumber})` },
                { header: "Status", cell: (w) => <Badge tone={statusTone(w.status)}>{humanizeStatus(w.status)}</Badge> },
                { header: "Date", align: "right", cell: (w) => formatDate(new Date(w.createdAt)) },
              ]}
              rows={withdrawals}
              getRowId={(w) => w.id}
              emptyTitle="No withdrawal requests submitted yet"
              emptyDescription="Your requested payouts will be tracked here."
            />
          </div>
        </div>

        {/* Withdrawal Modal */}
        {withdrawModalOpen && (
          <Modal
            open
            onClose={() => setWithdrawModalOpen(false)}
            title="Request Payout / Withdrawal"
            description={`Available for payout: ${formatTaka(wallet?.availableBalance || 0)}`}
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setWithdrawModalOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleRequestWithdrawal}>Submit Request</Button>
              </div>
            }
          >
            <div className="flex flex-col gap-4">
              <TextField
                label="Amount (BDT)"
                type="number"
                value={withdrawAmount.toString()}
                onChange={(val) => setWithdrawAmount(Number(val))}
                required
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor="payout-method" className="text-xs font-semibold text-ink-800">
                  Payment Method
                </label>
                <select
                  id="payout-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as "BKASH" | "NAGAD" | "BANK")}
                  className="h-11 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                >
                  <option value="BKASH">bKash (Mobile Wallet)</option>
                  <option value="NAGAD">Nagad (Mobile Wallet)</option>
                  <option value="BANK">Bank Transfer</option>
                </select>
              </div>
              <TextField
                label="Account / Phone Number"
                value={accountDetails}
                onChange={setAccountDetails}
                placeholder="e.g. 017XXXXXXXX or Bank Account No"
                required
              />
            </div>
          </Modal>
        )}
      </Container>
    </div>
  );
}
