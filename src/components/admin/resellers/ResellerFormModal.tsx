"use client";

import { useState } from "react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import { TextField, SelectField } from "@/components/admin/form";
import { formatTaka } from "@/lib/format";
import { useAdminService } from "@/lib/admin/store";
import type {
  AdminReseller,
  CommissionType,
  ResellerInput,
  ResellerStatus,
} from "@/lib/admin/store";

const STATUS_OPTIONS: { value: ResellerStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];

const COMMISSION_TYPE_OPTIONS: { value: CommissionType; label: string }[] = [
  { value: "PERCENTAGE", label: "Percentage (%)" },
  { value: "FIXED", label: "Fixed (৳ per sale)" },
];

function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function initialInput(reseller: AdminReseller | null): ResellerInput {
  if (reseller) {
    return {
      fullName: reseller.fullName,
      email: reseller.email,
      phone: reseller.phone,
      status: reseller.status,
      referralCode: reseller.referralCode,
      commissionType: reseller.commissionType,
      commissionValue: reseller.commissionValue,
      walletBalance: reseller.walletBalance,
      totalSales: reseller.totalSales,
      totalEarnings: reseller.totalEarnings,
      totalWithdrawn: reseller.totalWithdrawn,
    };
  }
  return {
    fullName: "",
    email: "",
    phone: "",
    status: "PENDING",
    referralCode: "",
    commissionType: "PERCENTAGE",
    commissionValue: 10,
    walletBalance: 0,
    totalSales: 0,
    totalEarnings: 0,
    totalWithdrawn: 0,
  };
}

interface ResellerFormModalProps {
  reseller: AdminReseller | null;
  onClose: () => void;
}

/** Create/edit reseller form. Mount with a fresh `key` per open so state resets. */
export default function ResellerFormModal({ reseller, onClose }: ResellerFormModalProps) {
  const service = useAdminService();
  const [draft, setDraft] = useState<ResellerInput>(() => initialInput(reseller));
  const [error, setError] = useState<string | null>(null);

  function patch(update: Partial<ResellerInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  function save() {
    if (!draft.fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!draft.phone.trim()) {
      setError("Phone number is required.");
      return;
    }
    if (!draft.referralCode.trim()) {
      setError("Referral code is required.");
      return;
    }
    setError(null);

    const input: ResellerInput = {
      ...draft,
      commissionValue: Math.max(0, toNumber(String(draft.commissionValue))),
      walletBalance: Math.max(0, toNumber(String(draft.walletBalance))),
      totalSales: Math.max(0, toNumber(String(draft.totalSales))),
      totalEarnings: Math.max(0, toNumber(String(draft.totalEarnings))),
      totalWithdrawn: Math.max(0, toNumber(String(draft.totalWithdrawn))),
    };

    if (reseller) service.resellers.update(reseller.id, input);
    else service.resellers.create(input);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={reseller ? `Edit ${reseller.fullName}` : "Create reseller"}
      description="Set the reseller profile, commission, and wallet."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{reseller ? "Save reseller" : "Create reseller"}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {error && (
          <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
            {error}
          </p>
        )}

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Full name"
            required
            value={draft.fullName}
            onChange={(fullName) => patch({ fullName })}
            autoFocus
          />
          <TextField
            label="Phone"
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
            label="Referral code"
            required
            mono
            value={draft.referralCode}
            onChange={(referralCode) => patch({ referralCode })}
          />
          <SelectField
            label="Status"
            value={draft.status}
            onChange={(value) => patch({ status: value as ResellerStatus })}
            options={STATUS_OPTIONS}
          />
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Commission type"
            value={draft.commissionType}
            onChange={(value) => patch({ commissionType: value as CommissionType })}
            options={COMMISSION_TYPE_OPTIONS}
          />
          <TextField
            label="Commission value"
            type="number"
            min={0}
            value={String(draft.commissionValue)}
            onChange={(value) => patch({ commissionValue: toNumber(value) })}
            hint={draft.commissionType === "PERCENTAGE" ? "Percentage (0–100)." : "Fixed BDT per sale."}
          />
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Wallet balance (৳)"
            type="number"
            min={0}
            value={String(draft.walletBalance)}
            onChange={(value) => patch({ walletBalance: toNumber(value) })}
          />
          <TextField
            label="Total sales (৳)"
            type="number"
            min={0}
            value={String(draft.totalSales)}
            onChange={(value) => patch({ totalSales: toNumber(value) })}
          />
          <TextField
            label="Total earnings (৳)"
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
      </div>
    </Modal>
  );
}
