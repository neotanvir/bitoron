"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { useToast } from "@/components/ui/ToastProvider";
import { updateResellerProfitClearanceSettingAction } from "@/app/actions/admin/settingsActions";

interface ProfitClearanceFormProps {
  initialDays: number;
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

export default function ProfitClearanceForm({
  initialDays,
  initialUpdatedAt,
  embedded = false,
}: ProfitClearanceFormProps) {
  const { success, error } = useToast();
  const [days, setDays] = useState(initialDays);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);

  async function handleSave() {
    setSaving(true);
    const result = await updateResellerProfitClearanceSettingAction(days);
    setSaving(false);

    if (!result.success) {
      error(result.error);
      return;
    }
    setDays(result.days);
    setUpdatedAt(new Date().toISOString());
    success("Reseller profit clearance window updated.");
  }

  const fields = (
    <>
      <div>
        {!embedded && <h2 className="text-sm font-bold text-ink-900">Reseller Profit Clearance Window</h2>}
        <p className="mt-1 text-xs text-ink-500">
          How long a reseller&apos;s earned profit stays pending after an order is delivered before an
          admin can release it to their available (withdrawable) balance.
        </p>
        {updatedAt && (
          <p className="mt-2 text-xs text-ink-400">Last updated {formatUpdatedAt(updatedAt)}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Clearance period (days)"
          type="number"
          min={0}
          value={String(days)}
          onChange={(v) => setDays(Math.max(0, Number(v) || 0))}
          hint="e.g. 7"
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
            "Save Clearance Window"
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
