"use client";

import { useState } from "react";
import Modal from "@/components/admin/Modal";
import { TextField, SelectField } from "@/components/admin/form";
import { formatTaka } from "@/lib/format";
import type { ResellerStatus } from "@prisma/client";
import {
  createAdminResellerAction,
  updateAdminResellerAction,
  type AdminResellerListItem,
} from "@/app/actions/admin/resellerAdminActions";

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
}

const STATUS_OPTIONS: { value: ResellerStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "REJECTED", label: "Rejected" },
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
        const res = await updateAdminResellerAction({
          resellerId: reseller.id,
          fullName: draft.fullName,
          phone: draft.phone,
          resellerCode: draft.resellerCode || undefined,
          status: draft.status as ResellerStatus,
        });
        if (!res.success) {
          setError(res.error || "Failed to update reseller.");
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
      </form>
    </Modal>
  );
}
