"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { useToast } from "@/components/ui/ToastProvider";
import { updateDeliveryChargesAction } from "@/app/actions/admin/settingsActions";
import type { DeliveryCharges } from "@/lib/delivery";

interface DeliveryChargesFormProps {
  initialCharges: DeliveryCharges;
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

export default function DeliveryChargesForm({
  initialCharges,
  initialUpdatedAt,
  embedded = false,
}: DeliveryChargesFormProps) {
  const { success, error } = useToast();
  const [draft, setDraft] = useState<DeliveryCharges>(initialCharges);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);

  function patch(field: keyof DeliveryCharges, value: string) {
    setDraft((prev) => ({ ...prev, [field]: Math.max(0, Number(value) || 0) }));
  }

  async function handleSave() {
    setSaving(true);
    const result = await updateDeliveryChargesAction(draft);
    setSaving(false);

    if (!result.success) {
      error(result.error);
      return;
    }
    setDraft(result.charges);
    setUpdatedAt(new Date().toISOString());
    success("Delivery charges updated.");
  }

  const zoneFields = (
    <>
      <div>
        {!embedded && <h2 className="text-sm font-bold text-ink-900">Zone fees (BDT)</h2>}
        <p className="mt-1 text-xs text-ink-500">
          Every checkout resolves the customer&apos;s district to one of these three zones and
          charges the matching fee — the same calculation runs again on the server when the
          order is placed, so this is the single source of truth for shipping cost.
        </p>
        {updatedAt && (
          <p className="mt-2 text-xs text-ink-400">Last updated {formatUpdatedAt(updatedAt)}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Dhaka City Fee"
          type="number"
          min={0}
          value={String(draft.insideDhaka)}
          onChange={(v) => patch("insideDhaka", v)}
          hint="District = Dhaka (city area)"
        />
        <TextField
          label="Dhaka Peripheral Fee"
          type="number"
          min={0}
          value={String(draft.dhakaPeripheral)}
          onChange={(v) => patch("dhakaPeripheral", v)}
          hint="Savar, Keraniganj, Narayanganj, Dhamrai, Dohar, Nawabganj"
        />
        <TextField
          label="Outside Dhaka Fee"
          type="number"
          min={0}
          value={String(draft.outsideDhaka)}
          onChange={(v) => patch("outsideDhaka", v)}
          hint="All other districts"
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
            "Save Delivery Charges"
          )}
        </Button>
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex flex-col gap-4">{zoneFields}</div>;
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
        {zoneFields}
      </section>
      <Link href="/admin/settings" className="text-xs font-semibold text-ink-600 hover:text-ink-900">
        ← Back to Settings
      </Link>
    </div>
  );
}
