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
import { useOrders, useResellers, useWithdrawals } from "@/lib/admin/store/hooks";
import { useAdminService } from "@/lib/admin/store/service";
import { Check, Copy, DollarSign, Share2, Wallet } from "lucide-react";
import type { AdminOrder } from "@/lib/admin/store";

export default function ResellerDashboardClient({
  initialOrders,
}: {
  initialOrders?: AdminOrder[];
} = {}) {
  const { user } = useAuth();
  const resellers = useResellers();
  const hookOrders = useOrders();
  const orders = initialOrders ?? hookOrders;
  const withdrawals = useWithdrawals();
  const service = useAdminService();

  const [copied, setCopied] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState(1000);
  const [paymentMethod, setPaymentMethod] = useState<"BKASH" | "NAGAD" | "BANK">("BKASH");
  const [accountDetails, setAccountDetails] = useState("");

  const currentReseller = useMemo(() => {
    return (
      resellers.find((r) => r.email === user?.email || r.id === user?.id) ||
      resellers[0] || {
        id: "res_demo",
        fullName: user?.name || "Reseller Demo",
        email: user?.email || "reseller@example.com",
        referralCode: "NUSRAT10",
        walletBalance: 12450,
        pendingBalance: 3200,
        totalEarnings: 15650,
        totalWithdrawn: 5000,
      }
    );
  }, [resellers, user]);

  const referralLink = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://bitoron.bd";
    return `${origin}/products?ref=${currentReseller.referralCode}`;
  }, [currentReseller.referralCode]);

  const attributedOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        o.resellerId === currentReseller.id ||
        o.referralCode?.toUpperCase() === currentReseller.referralCode?.toUpperCase(),
    );
  }, [orders, currentReseller]);

  const myWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => w.resellerId === currentReseller.id);
  }, [withdrawals, currentReseller]);

  function handleCopyLink() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function handleRequestWithdrawal() {
    if (withdrawAmount <= 0 || withdrawAmount > (currentReseller.walletBalance || 0)) return;
    if (!accountDetails.trim()) return;

    service.withdrawals.request(
      currentReseller.id,
      currentReseller.fullName,
      Number(withdrawAmount),
      paymentMethod,
      accountDetails.trim(),
    );
    setWithdrawModalOpen(false);
    setAccountDetails("");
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
              Welcome back, {currentReseller.fullName}
            </h1>
            <p className="mt-1 text-xs text-primary-100 sm:text-sm">
              Referral Code: <span className="font-mono font-bold text-white">{currentReseller.referralCode}</span>
            </p>
          </div>
          <Button onClick={() => setWithdrawModalOpen(true)} size="lg" className="w-fit shrink-0 bg-white text-ink-900 hover:bg-gray-100">
            <Wallet className="size-4 text-primary-600" aria-hidden="true" />
            Request Withdrawal
          </Button>
        </div>

        {/* Metrics Overview */}
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Available Balance</span>
              <DollarSign className="size-4 text-success-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-success-600">
              {formatTaka(currentReseller.walletBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Ready for instant payout</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Pending Settlement</span>
              <Wallet className="size-4 text-accent-500" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-accent-500">
              {formatTaka(currentReseller.pendingBalance || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Released upon order delivery</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Lifetime Earnings</span>
              <DollarSign className="size-4 text-primary-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(currentReseller.totalEarnings || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Total commissions earned</p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">Total Withdrawn</span>
              <Wallet className="size-4 text-ink-500" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-ink-900">
              {formatTaka(currentReseller.totalWithdrawn || 0)}
            </p>
            <p className="mt-1 text-xs text-ink-500">Paid out to your accounts</p>
          </div>
        </div>

        {/* Shareable Referral Link */}
        <div className="rounded-2xl border border-primary-100 bg-primary-50/50 p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-ink-900">
                <Share2 className="size-4 text-primary-600" aria-hidden="true" />
                Your Exclusive Referral Link
              </h2>
              <p className="text-xs text-ink-600">
                Share this link on Facebook, WhatsApp, or Instagram. Orders placed via your link automatically attribute profit to your wallet.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={referralLink}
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

        {/* Tables: Orders & Withdrawals */}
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
              rows={attributedOrders}
              getRowId={(o) => o.id}
              emptyTitle="No attributed orders yet"
            />
          </div>

          {/* Withdrawal History */}
          <div className="flex flex-col gap-4">
            <h2 className="text-lg font-bold text-ink-900">Withdrawal History</h2>
            <DataTable
              columns={[
                { header: "Amount", cell: (w) => <span className="font-bold text-ink-900">{formatTaka(w.amount)}</span> },
                { header: "Method", cell: (w) => `${w.paymentMethod} (${w.accountDetails})` },
                { header: "Status", cell: (w) => <Badge tone={statusTone(w.status)}>{humanizeStatus(w.status)}</Badge> },
                { header: "Date", align: "right", cell: (w) => formatDate(new Date(w.createdAt)) },
              ]}
              rows={myWithdrawals}
              getRowId={(w) => w.id}
              emptyTitle="No withdrawal requests submitted yet"
            />
          </div>
        </div>

        {/* Withdrawal Modal */}
        {withdrawModalOpen && (
          <Modal
            open
            onClose={() => setWithdrawModalOpen(false)}
            title="Request Payout / Withdrawal"
            description={`Available for payout: ${formatTaka(currentReseller.walletBalance || 0)}`}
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
