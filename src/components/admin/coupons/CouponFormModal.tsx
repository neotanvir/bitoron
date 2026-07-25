"use client";

import { useState } from "react";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import { TextField, SelectField } from "@/components/admin/form";
import { useAdminService, useCoupons } from "@/lib/admin/store";
import type { AdminCoupon, CouponInput, CouponType } from "@/lib/admin/store";

const TYPE_OPTIONS: { value: CouponType; label: string }[] = [
  { value: "PERCENTAGE", label: "Percentage (%)" },
  { value: "FIXED", label: "Fixed (৳)" },
];

function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function initialInput(coupon: AdminCoupon | null): CouponInput {
  if (coupon) {
    return {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minPurchase: coupon.minPurchase,
      expiresAt: coupon.expiresAt,
      usageLimit: coupon.usageLimit,
      active: coupon.active,
    };
  }
  return {
    code: "",
    type: "PERCENTAGE",
    value: 10,
    minPurchase: 0,
    expiresAt: null,
    usageLimit: 0,
    active: true,
  };
}

interface CouponFormModalProps {
  coupon: AdminCoupon | null;
  onClose: () => void;
}

/** Create/edit coupon form. Mount with a fresh `key` per open so state resets. */
export default function CouponFormModal({ coupon, onClose }: CouponFormModalProps) {
  const service = useAdminService();
  const existingCoupons = useCoupons();
  const [draft, setDraft] = useState<CouponInput>(() => initialInput(coupon));
  const [error, setError] = useState<string | null>(null);

  function patch(update: Partial<CouponInput>) {
    setDraft((current) => ({ ...current, ...update }));
  }

  function save() {
    const formattedCode = draft.code.trim().toUpperCase();
    if (!formattedCode) {
      setError("Coupon code is required.");
      return;
    }

    const isDuplicate = existingCoupons.some(
      (c) => c.code.toUpperCase() === formattedCode && c.id !== coupon?.id,
    );
    if (isDuplicate) {
      setError(`Coupon code "${formattedCode}" already exists.`);
      return;
    }

    if (draft.type === "PERCENTAGE" && (draft.value < 0 || draft.value > 100)) {
      setError("Percentage discount must be between 0% and 100%.");
      return;
    }

    if (draft.value <= 0) {
      setError("Discount value must be greater than 0.");
      return;
    }

    setError(null);

    const input: CouponInput = {
      ...draft,
      code: formattedCode,
      value: Math.max(0, toNumber(String(draft.value))),
      minPurchase: Math.max(0, toNumber(String(draft.minPurchase))),
      usageLimit: Math.max(0, toNumber(String(draft.usageLimit))),
    };

    if (coupon) service.coupons.update(coupon.id, input);
    else service.coupons.create(input);
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={coupon ? `Edit ${coupon.code}` : "Create coupon"}
      description="Set the discount, rules, and validity."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>{coupon ? "Save coupon" : "Create coupon"}</Button>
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
            label="Coupon code"
            required
            mono
            value={draft.code}
            onChange={(code) => patch({ code })}
            placeholder="SUMMER15"
            autoFocus
          />
          <SelectField
            label="Discount type"
            value={draft.type}
            onChange={(value) => patch({ type: value as CouponType })}
            options={TYPE_OPTIONS}
          />
          <TextField
            label={draft.type === "PERCENTAGE" ? "Discount (%)" : "Discount (৳)"}
            type="number"
            min={0}
            value={String(draft.value)}
            onChange={(value) => patch({ value: toNumber(value) })}
          />
          <TextField
            label="Minimum purchase (৳)"
            type="number"
            min={0}
            value={String(draft.minPurchase)}
            onChange={(value) => patch({ minPurchase: toNumber(value) })}
            hint="0 = no minimum."
          />
          <TextField
            label="Expiry date"
            type="date"
            value={draft.expiresAt ? draft.expiresAt.slice(0, 10) : ""}
            onChange={(value) => patch({ expiresAt: value || null })}
            hint="Leave empty for no expiry."
          />
          <TextField
            label="Usage limit"
            type="number"
            min={0}
            value={String(draft.usageLimit)}
            onChange={(value) => patch({ usageLimit: toNumber(value) })}
            hint="0 = unlimited."
          />
        </section>

        <label className="flex items-center gap-2.5 text-sm font-medium text-ink-800">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(event) => patch({ active: event.target.checked })}
            className="size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
          Active
        </label>
      </div>
    </Modal>
  );
}
