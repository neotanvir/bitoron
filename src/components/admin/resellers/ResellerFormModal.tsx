"use client";

import { useRef, useState } from "react";
import Modal from "@/components/admin/Modal";
import { TextField, SelectField, ToggleField } from "@/components/admin/form";
import { formatTaka } from "@/lib/format";
import type { ResellerStatus } from "@prisma/client";
import {
  createAdminResellerAction,
  updateAdminResellerAction,
  ensureResellerWalletAction,
  type AdminResellerListItem,
} from "@/app/actions/admin/resellerAdminActions";
import { addWalletBalanceAction } from "@/app/actions/admin/financeActions";
import { computeWalletCreditDelta, resellerAdjustmentReference } from "@/lib/finance/manualCredit";
import { createId } from "@/lib/admin/store/ids";

export interface ResellerFormInput {
  fullName: string;
  email: string;
  phone: string;
  status: ResellerStatus;
  resellerCode?: string;
  walletBalance: number;
  totalSales: number;
  totalEarnings: number;
  totalWithdrawn: number;

  // Subscription — admin bookkeeping only, not automated billing.
  subscriptionPlan: string;
  subscriptionFee: number;
  subscriptionPaymentStatus: string;
  /** yyyy-mm-dd, or "" for unset. */
  subscriptionPaymentDate: string;
  subscriptionPaymentMethod: string;
  subscriptionPaymentReference: string;

  // Security deposit — "custom" reveals securityDepositCustomAmount, which
  // becomes the reseller's override; "default" clears the override.
  securityDepositMode: "default" | "custom";
  securityDepositCustomAmount: number;
}

const STATUS_OPTIONS: { value: ResellerStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "REJECTED", label: "Rejected" },
];

const SUBSCRIPTION_PLAN_OPTIONS = [
  { value: "", label: "No plan recorded" },
  { value: "STARTER", label: "Starter" },
  { value: "PREMIUM", label: "Premium" },
];

const SUBSCRIPTION_PAYMENT_STATUS_OPTIONS = [
  { value: "UNPAID", label: "Unpaid" },
  { value: "PAID", label: "Paid" },
  { value: "OVERDUE", label: "Overdue" },
];

const SUBSCRIPTION_PAYMENT_METHOD_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Card" },
];

function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function initialInput(reseller: AdminResellerListItem | null): ResellerFormInput {
  if (reseller) {
    return {
      fullName: reseller.fullName,
      email: reseller.email,
      phone: reseller.phone,
      status: reseller.status,
      resellerCode: reseller.resellerCode ?? "",
      walletBalance: reseller.walletBalance,
      totalSales: reseller.totalSales,
      totalEarnings: reseller.totalEarnings ?? 0,
      totalWithdrawn: 0,
      subscriptionPlan: reseller.subscriptionPlan ?? "",
      subscriptionFee: reseller.subscriptionFee ?? 0,
      subscriptionPaymentStatus: reseller.subscriptionPaymentStatus ?? "UNPAID",
      subscriptionPaymentDate: reseller.subscriptionPaymentDate ? reseller.subscriptionPaymentDate.slice(0, 10) : "",
      subscriptionPaymentMethod: reseller.subscriptionPaymentMethod ?? "",
      subscriptionPaymentReference: reseller.subscriptionPaymentReference ?? "",
      securityDepositMode: reseller.securityDepositOverride != null ? "custom" : "default",
      securityDepositCustomAmount: reseller.securityDepositOverride ?? reseller.resolvedSecurityDeposit,
    };
  }
  return {
    fullName: "",
    email: "",
    phone: "",
    status: "PENDING",
    resellerCode: "",
    walletBalance: 0,
    totalSales: 0,
    totalEarnings: 0,
    totalWithdrawn: 0,
    subscriptionPlan: "",
    subscriptionFee: 0,
    subscriptionPaymentStatus: "UNPAID",
    subscriptionPaymentDate: "",
    subscriptionPaymentMethod: "",
    subscriptionPaymentReference: "",
    securityDepositMode: "default",
    securityDepositCustomAmount: 0,
  };
}

interface ResellerFormModalProps {
  reseller: AdminResellerListItem | null;
  onClose: () => void;
  onSuccess?: () => void;
}

/** Create/edit reseller form. Mount with a fresh `key` per open so state resets. */
export default function ResellerFormModal({ reseller, onClose, onSuccess }: ResellerFormModalProps) {
  const [draft, setDraft] = useState<ResellerFormInput>(() => initialInput(reseller));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Wallet-balance tracking for the edit flow. `baseline` is captured once at
  // mount: the credit action's revalidatePath("/admin/resellers") can refresh
  // the `reseller` prop mid-session, and rebasing on a refreshed prop while
  // also counting `credited` would double-subtract the same credit.
  const baselineBalanceRef = useRef(reseller ? reseller.walletBalance : 0);
  const creditedRef = useRef(0);
  const creditIntentIdRef = useRef<string | null>(null);

  function patch(update: Partial<ResellerFormInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  async function save() {
    if (!draft.fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!draft.phone.trim()) {
      setError("Phone number is required.");
      return;
    }
    setError(null);
    setSaving(true);

    try {
      if (reseller) {
        // Wallet balance isn't a plain reseller field — it's an append-only
        // ledger, so an increase here is applied as a credit transaction via
        // the same action /admin/wallets uses. Decreases aren't supported
        // from this field (the ledger has no debit-adjustment entry type).
        //
        // Ordering and idempotency are both load-bearing:
        //  1. Run this before updateAdminResellerAction: that action's
        //     revalidatePath triggers an automatic route refresh as soon as it
        //     resolves, which was cancelling this second request when it ran
        //     after — the balance credit silently never happened.
        //  2. The credit carries a stable `reference` idempotency key, so if
        //     the update fails and the admin retries, the server treats the
        //     repeated credit as a no-op replay (see lib/finance/manualCredit).
        //     The `credited` ref below is only UX bookkeeping — financial
        //     integrity is enforced server-side.
        const delta = computeWalletCreditDelta(
          draft.walletBalance,
          baselineBalanceRef.current,
          creditedRef.current,
        );
        if (delta > 0) {
          let walletId = reseller.walletId;
          if (!walletId) {
            // No wallet yet (e.g. approved before wallet auto-provisioning
            // existed) — initialize one now rather than blocking the admin.
            const walletRes = await ensureResellerWalletAction(reseller.id);
            if (!walletRes.success || !walletRes.walletId) {
              setError(walletRes.error || "Failed to initialize wallet for this reseller.");
              setSaving(false);
              return;
            }
            walletId = walletRes.walletId;
          }
          creditIntentIdRef.current ??= createId("credit");
          const balanceRes = await addWalletBalanceAction({
            walletId,
            amount: delta,
            remarks: "Adjusted via reseller profile",
            reference: resellerAdjustmentReference(reseller.id, creditIntentIdRef.current, delta),
          });
          if (!balanceRes.success) {
            setError(balanceRes.error || "Failed to update wallet balance.");
            setSaving(false);
            return;
          }
          creditedRef.current += delta;
        }

        const res = await updateAdminResellerAction({
          resellerId: reseller.id,
          fullName: draft.fullName,
          phone: draft.phone,
          resellerCode: draft.resellerCode || undefined,
          status: draft.status as ResellerStatus,
          subscriptionPlan: draft.subscriptionPlan || null,
          subscriptionFee: draft.subscriptionFee || null,
          subscriptionPaymentStatus: draft.subscriptionPaymentStatus || null,
          subscriptionPaymentDate: draft.subscriptionPaymentDate || null,
          subscriptionPaymentMethod: draft.subscriptionPaymentMethod || null,
          subscriptionPaymentReference: draft.subscriptionPaymentReference.trim() || null,
          securityDepositOverride: draft.securityDepositMode === "custom" ? draft.securityDepositCustomAmount : null,
        });
        if (!res.success) {
          setError(
            (res.error || "Failed to update reseller.") +
              (creditedRef.current > 0
                ? " The wallet balance increase was already applied — retrying will not credit it again."
                : ""),
          );
          setSaving(false);
          return;
        }
      } else {
        const res = await createAdminResellerAction({
          fullName: draft.fullName,
          email: draft.email || `reseller_${Date.now()}@bitoron.bd`,
          phone: draft.phone,
          resellerCode: draft.resellerCode || undefined,
          status: draft.status as ResellerStatus,
        });
        if (!res.success) {
          setError(res.error || "Failed to create reseller.");
          setSaving(false);
          return;
        }
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save reseller.");
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={reseller ? `Edit ${reseller.fullName}` : "Create reseller"}
      footer={
        <div className="flex justify-end gap-2 px-6 pb-6">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-full border border-gray-200 px-4 text-sm font-semibold text-ink-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="h-10 rounded-full bg-primary-600 px-5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : reseller ? "Update Reseller" : "Create Reseller"}
          </button>
        </div>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="flex flex-col gap-5 p-6"
      >
        {error ? (
          <div className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-700" role="alert">
            {error}
          </div>
        ) : null}

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Full name"
            required
            value={draft.fullName}
            onChange={(fullName) => patch({ fullName })}
          />
          <TextField
            label="Phone number"
            required
            type="tel"
            value={draft.phone}
            onChange={(phone) => patch({ phone })}
          />
          <TextField
            label="Email"
            type="email"
            value={draft.email}
            onChange={(email) => patch({ email })}
          />
          <TextField
            label="Reseller code"
            mono
            value={draft.resellerCode ?? ""}
            onChange={(val) => patch({ resellerCode: val })}
          />
          <SelectField
            label="Status"
            value={draft.status}
            onChange={(value) => patch({ status: value as ResellerStatus })}
            options={STATUS_OPTIONS}
          />
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Wallet balance (৳)"
            type="number"
            min={0}
            value={String(draft.walletBalance)}
            onChange={(value) => patch({ walletBalance: toNumber(value) })}
            disabled={!reseller}
            hint={reseller ? "Increasing this credits the wallet. Decreases are not applied here." : "Set after the reseller is created."}
          />
          <TextField
            label="Total sales (৳)"
            type="number"
            min={0}
            value={String(draft.totalSales)}
            onChange={(value) => patch({ totalSales: toNumber(value) })}
          />
          <TextField
            label="Total profit earnings (৳)"
            type="number"
            min={0}
            value={String(draft.totalEarnings)}
            onChange={(value) => patch({ totalEarnings: toNumber(value) })}
          />
          <TextField
            label="Total withdrawn (৳)"
            type="number"
            min={0}
            value={String(draft.totalWithdrawn)}
            onChange={(value) => patch({ totalWithdrawn: toNumber(value) })}
          />
        </section>

        <section className="rounded-xl border border-gray-100 bg-gray-50/70 p-4 text-sm text-ink-500">
          Available to withdraw:{" "}
          <span className="font-semibold text-ink-900">
            {formatTaka(Math.max(0, draft.walletBalance))}
          </span>
        </section>

        {reseller && (
          <>
            <section className="flex flex-col gap-4 rounded-xl border border-gray-100 p-4">
              <h3 className="text-sm font-bold text-ink-900">Subscription (bookkeeping only)</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  label="Plan"
                  value={draft.subscriptionPlan}
                  onChange={(value) => patch({ subscriptionPlan: value })}
                  options={SUBSCRIPTION_PLAN_OPTIONS}
                />
                <TextField
                  label="Subscription fee (৳)"
                  type="number"
                  min={0}
                  value={String(draft.subscriptionFee)}
                  onChange={(value) => patch({ subscriptionFee: toNumber(value) })}
                />
                <SelectField
                  label="Payment status"
                  value={draft.subscriptionPaymentStatus}
                  onChange={(value) => patch({ subscriptionPaymentStatus: value })}
                  options={SUBSCRIPTION_PAYMENT_STATUS_OPTIONS}
                />
                <TextField
                  label="Payment date"
                  type="date"
                  value={draft.subscriptionPaymentDate}
                  onChange={(value) => patch({ subscriptionPaymentDate: value })}
                />
                <SelectField
                  label="Payment method"
                  value={draft.subscriptionPaymentMethod}
                  onChange={(value) => patch({ subscriptionPaymentMethod: value })}
                  options={SUBSCRIPTION_PAYMENT_METHOD_OPTIONS}
                />
                <TextField
                  label="Payment reference (optional)"
                  value={draft.subscriptionPaymentReference}
                  onChange={(value) => patch({ subscriptionPaymentReference: value })}
                  hint="Transaction ID, receipt number, etc."
                />
              </div>
            </section>

            <section className="flex flex-col gap-4 rounded-xl border border-gray-100 p-4">
              <h3 className="text-sm font-bold text-ink-900">Security deposit</h3>
              <ToggleField
                label="Use a custom amount for this reseller"
                hint="Off uses the admin-wide default set in Settings."
                checked={draft.securityDepositMode === "custom"}
                onChange={(useCustom) =>
                  patch({
                    securityDepositMode: useCustom ? "custom" : "default",
                    securityDepositCustomAmount:
                      useCustom && draft.securityDepositCustomAmount === 0
                        ? reseller.resolvedSecurityDeposit
                        : draft.securityDepositCustomAmount,
                  })
                }
              />
              {draft.securityDepositMode === "custom" && (
                <TextField
                  label="Custom required deposit (৳)"
                  type="number"
                  min={0}
                  value={String(draft.securityDepositCustomAmount)}
                  onChange={(value) => patch({ securityDepositCustomAmount: toNumber(value) })}
                />
              )}
              <div className="rounded-lg bg-gray-50/70 p-3 text-xs text-ink-500">
                Currently required: <span className="font-semibold text-ink-900">{formatTaka(reseller.resolvedSecurityDeposit)}</span>
                {" · "}
                Status:{" "}
                <span className={reseller.securityDepositStatus === "FUNDED" ? "font-semibold text-success-600" : "font-semibold text-accent-500"}>
                  {reseller.securityDepositStatus === "FUNDED" ? "Funded" : "Below Requirement"}
                </span>
              </div>
            </section>
          </>
        )}
      </form>
    </Modal>
  );
}
