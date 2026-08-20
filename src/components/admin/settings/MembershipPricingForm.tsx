"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { useToast } from "@/components/ui/ToastProvider";
import { updateMembershipPricingSettingAction } from "@/app/actions/admin/settingsActions";
import type { MembershipPricingConfig } from "@/lib/reseller/membershipPricing";

interface MembershipPricingFormProps {
  initialConfig: MembershipPricingConfig;
  initialUpdatedAt: string | null;
  /** Renders inline within another card (e.g. the main Settings page) instead of as its own bordered section with a "Back to Settings" link. */
  embedded?: boolean;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function MembershipPricingForm({
  initialConfig,
  initialUpdatedAt,
  embedded = false,
}: MembershipPricingFormProps) {
  const { success, error } = useToast();
  const [starterPrice, setStarterPrice] = useState(initialConfig.starter.price);
  const [premiumPrice, setPremiumPrice] = useState(initialConfig.premium.price);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);

  async function handleSave() {
    setSaving(true);
    const result = await updateMembershipPricingSettingAction({
      starter: { price: starterPrice },
      premium: { price: premiumPrice },
    });
    setSaving(false);

    if (!result.success) {
      error(result.error);
      return;
    }
    setStarterPrice(result.config.starter.price);
    setPremiumPrice(result.config.premium.price);
    setUpdatedAt(new Date().toISOString());
    success("Membership pricing updated.");
  }

  const fields = (
    <>
      <div>
        {!embedded && <h2 className="text-sm font-bold text-ink-900">Membership Pricing</h2>}
        <p className="mt-1 text-xs text-ink-500">
          Public Starter/Premium prices shown on the Become a Reseller and Pricing pages. Changes take
          effect immediately for new visitors — existing reseller records are never modified.
        </p>
        {updatedAt && (
          <p className="mt-2 text-xs text-ink-400">Last updated {formatUpdatedAt(updatedAt)}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Starter Price (৳/year)"
          type="number"
          min={0}
          value={String(starterPrice)}
          onChange={(v) => setStarterPrice(Math.max(0, Number(v) || 0))}
          hint="e.g. 1999"
        />
        <TextField
          label="Premium Price (৳/year)"
          type="number"
          min={0}
          value={String(premiumPrice)}
          onChange={(v) => setPremiumPrice(Math.max(0, Number(v) || 0))}
          hint="e.g. 2999"
        />
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-4">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            "Save Membership Pricing"
          )}
        </Button>
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex flex-col gap-4">{fields}</div>;
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
        {fields}
      </section>
      <Link href="/admin/settings" className="text-xs font-semibold text-ink-600 hover:text-ink-900">
        ← Back to Settings
      </Link>
    </div>
  );
}
