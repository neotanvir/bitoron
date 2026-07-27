"use client";

import { useState } from "react";
import Modal from "@/components/admin/Modal";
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
      referralNumber: reseller.referralNumber ?? reseller.referralCode ?? "",
      referralCode: reseller.referralCode ?? reseller.referralNumber ?? "",
      commissionType: reseller.commissionType ?? "PERCENTAGE",
      commissionValue: reseller.commissionValue ?? 0,
      walletBalance: reseller.walletBalance,
      totalSales: reseller.totalSales,
      totalEarnings: reseller.totalEarnings ?? 0,
      totalWithdrawn: reseller.totalWithdrawn,
    };
  }
  return {
    fullName: "",
    email: "",
    phone: "",
    status: "PENDING",
    referralNumber: "",
    referralCode: "",
    commissionType: "PERCENTAGE",
    commissionValue: 0,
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
    setError(null);

    const input: ResellerInput = {
      ...draft,
      referralNumber: draft.referralNumber || draft.referralCode || "",
      referralCode: draft.referralCode || draft.referralNumber || "",
      commissionValue: Math.max(0, toNumber(String(draft.commissionValue ?? 0))),
      walletBalance: Math.max(0, toNumber(String(draft.walletBalance))),
      totalSales: Math.max(0, toNumber(String(draft.totalSales))),
      totalEarnings: Math.max(0, toNumber(String(draft.totalEarnings ?? 0))),
      totalWithdrawn: Math.max(0, toNumber(String(draft.totalWithdrawn))),
    };

    if (reseller) {
      service.resellers.update(reseller.id, input);
    } else {
      service.resellers.create(input);
    }
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={reseller ? `Edit ${reseller.fullName}` : "Create reseller"}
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
            label="Referral number"
            mono
            value={draft.referralNumber ?? draft.referralCode ?? ""}
            onChange={(val) => patch({ referralNumber: val, referralCode: val })}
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
            value={draft.commissionType ?? "PERCENTAGE"}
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
      </form>
    </Modal>
  );
}
