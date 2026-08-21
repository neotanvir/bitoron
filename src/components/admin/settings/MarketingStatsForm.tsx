"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { useToast } from "@/components/ui/ToastProvider";
import { updateMarketingStatsSettingAction } from "@/app/actions/admin/settingsActions";
import type { MarketingStatsConfig } from "@/lib/marketing/marketingStats";

interface MarketingStatsFormProps {
  initialConfig: MarketingStatsConfig;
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

export default function MarketingStatsForm({
  initialConfig,
  initialUpdatedAt,
  embedded = false,
}: MarketingStatsFormProps) {
  const { success, error } = useToast();
  const [config, setConfig] = useState<MarketingStatsConfig>(initialConfig);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);

  function patch(update: Partial<MarketingStatsConfig>) {
    setConfig((current) => ({ ...current, ...update }));
  }

  async function handleSave() {
    setSaving(true);
    const result = await updateMarketingStatsSettingAction(config);
    setSaving(false);

    if (!result.success) {
      error(result.error);
      return;
    }
    setConfig(result.config);
    setUpdatedAt(new Date().toISOString());
    success("Marketing statistics updated.");
  }

  const fields = (
    <>
      <div>
        {!embedded && <h2 className="text-sm font-bold text-ink-900">Marketing Statistics</h2>}
        <p className="mt-1 text-xs text-ink-500">
          Public stat copy shown on marketing pages (reseller count, product count, etc.). These are
          display strings, not live computed data. Not yet connected to any storefront page.
        </p>
        {updatedAt && (
          <p className="mt-2 text-xs text-ink-400">Last updated {formatUpdatedAt(updatedAt)}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField
          label="Resellers Count"
          value={config.resellersCount}
          onChange={(v) => patch({ resellersCount: v })}
          hint="e.g. 10,000+"
        />
        <TextField
          label="Products Count"
          value={config.productsCount}
          onChange={(v) => patch({ productsCount: v })}
          hint="e.g. 5,000+"
        />
        <TextField
          label="Orders Delivered"
          value={config.ordersDelivered}
          onChange={(v) => patch({ ordersDelivered: v })}
          hint="e.g. 500,000+"
        />
        <TextField
          label="Average Profit"
          value={config.averageProfit}
          onChange={(v) => patch({ averageProfit: v })}
          hint="e.g. 40%"
        />
        <TextField
          label="Districts Served"
          value={config.districts}
          onChange={(v) => patch({ districts: v })}
          hint="e.g. 64"
        />
        <TextField
          label="Payout Hours"
          value={config.payoutHours}
          onChange={(v) => patch({ payoutHours: v })}
          hint="e.g. 24"
        />
        <TextField
          label="Delivery Days"
          value={config.deliveryDays}
          onChange={(v) => patch({ deliveryDays: v })}
          hint="e.g. 2-5 days"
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
            "Save Marketing Statistics"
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
