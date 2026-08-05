"use client";

import { useState } from "react";
import { BadgeCheck, Loader2, Tag, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { formatTaka } from "@/lib/format";
import type { AppliedCoupon, CouponResult } from "@/lib/checkout";

interface CouponInputProps {
  coupon: AppliedCoupon | null;
  onApply: (code: string) => Promise<CouponResult>;
  onRemove: () => void;
}

export default function CouponInput({ coupon, onApply, onRemove }: CouponInputProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function handleApply() {
    if (checking || !code.trim()) return;
    setChecking(true);
    const result = await onApply(code);
    setChecking(false);
    if (result.ok) {
      setError(null);
      setCode("");
    } else {
      setError(result.error);
    }
  }

  if (coupon) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
        <span className="flex items-center gap-2 text-sm font-medium text-ink-800">
          <BadgeCheck className="size-4 text-success-600" aria-hidden="true" />
          <span className="font-semibold">{coupon.code}</span>
          <span className="text-success-600">−{formatTaka(coupon.discount)}</span>
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove coupon ${coupon.code}`}
          className="flex size-7 items-center justify-center rounded-full text-ink-400 transition-colors duration-150 hover:bg-gray-50 hover:text-accent-500 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Tag
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleApply();
              }
            }}
            placeholder="Coupon code"
            aria-label="Coupon code"
            disabled={checking}
            className="h-11 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-ink-900 uppercase placeholder:normal-case placeholder:text-ink-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>
        <Button type="button" variant="secondary" onClick={handleApply} disabled={checking}>
          {checking ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : "Apply"}
        </Button>
      </div>
      {error && <p className="text-xs font-medium text-accent-500">{error}</p>}
    </div>
  );
}
