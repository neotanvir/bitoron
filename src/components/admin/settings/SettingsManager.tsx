"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import Button from "@/components/ui/Button";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { TextField, TextareaField, ToggleField } from "@/components/admin/form";
import { useAdminHydrated, useAdminService, useSettings } from "@/lib/admin/store";
import type { StoreSettings } from "@/lib/admin/store";
import { saveDeliveryConfig } from "@/lib/delivery";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
      <h2 className="text-sm font-bold text-ink-900">{title}</h2>
      {children}
    </section>
  );
}

export default function SettingsManager() {
  const settings = useSettings();
  const hydrated = useAdminHydrated();
  const service = useAdminService();

  const [draft, setDraft] = useState<StoreSettings | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    if (hydrated && !draft) setDraft(settings);
  }, [hydrated, settings, draft]);

  if (!hydrated || !draft) {
    return (
      <div className="flex items-center gap-2 py-16 text-ink-400">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        <span>Loading settings…</span>
      </div>
    );
  }

  function patch(update: Partial<StoreSettings>) {
    setDraft((current) => (current ? { ...current, ...update } : current));
  }

  function save() {
    if (draft) {
      service.settings.update(draft);
      saveDeliveryConfig({
        insideDhaka: { name: "Inside Dhaka City", ...draft.delivery.insideDhaka },
        dhakaPeripheral: draft.delivery.dhakaPeripheral
          ? { name: "Dhaka Surrounding Area", ...draft.delivery.dhakaPeripheral }
          : { name: "Dhaka Surrounding Area (Savar, Keraniganj, Narayanganj)", charge: 100, eta: "2–3 days" },
        outsideDhaka: { name: "Outside Dhaka", ...draft.delivery.outsideDhaka },
        sameDayAvailable: draft.delivery.sameDayAvailable,
        sameDayEta: draft.delivery.sameDayEta,
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card title="Store identity">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Store name" value={draft.storeName} onChange={(v) => patch({ storeName: v })} />
          <TextField label="Tagline" value={draft.tagline} onChange={(v) => patch({ tagline: v })} />
        </div>
        <TextField
          label="Logo URL"
          value={draft.logoUrl}
          onChange={(v) => patch({ logoUrl: v })}
          placeholder="/logo.svg"
        />
      </Card>

      <Card title="Contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Support email"
            type="email"
            value={draft.supportEmail}
            onChange={(v) => patch({ supportEmail: v })}
          />
          <TextField
            label="Support phone"
            type="tel"
            value={draft.supportPhone}
            onChange={(v) => patch({ supportPhone: v })}
          />
        </div>
        <TextareaField
          label="Address"
          value={draft.address}
          rows={2}
          onChange={(v) => patch({ address: v })}
        />
      </Card>

      <Card title="Localization & shipping">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Currency" value={draft.currency} onChange={(v) => patch({ currency: v })} />
          <TextField
            label="Currency symbol"
            value={draft.currencySymbol}
            onChange={(v) => patch({ currencySymbol: v })}
          />
          <TextField
            label="Free shipping over (৳)"
            type="number"
            min={0}
            value={String(draft.freeShippingThreshold)}
            onChange={(v) => patch({ freeShippingThreshold: Number(v) || 0 })}
          />
        </div>
      </Card>

      <Card title="Social links">
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Facebook" value={draft.facebookUrl} onChange={(v) => patch({ facebookUrl: v })} />
          <TextField
            label="Instagram"
            value={draft.instagramUrl}
            onChange={(v) => patch({ instagramUrl: v })}
          />
          <TextField label="YouTube" value={draft.youtubeUrl} onChange={(v) => patch({ youtubeUrl: v })} />
        </div>
      </Card>

      <Card title="Checkout & features">
        <ToggleField
          label="Cash on delivery"
          hint="Allow customers to pay on delivery."
          checked={draft.codEnabled}
          onChange={(codEnabled) => patch({ codEnabled })}
        />
        <ToggleField
          label="Online payment"
          hint="Enable card / mobile-wallet payment at checkout."
          checked={draft.onlinePaymentEnabled}
          onChange={(onlinePaymentEnabled) => patch({ onlinePaymentEnabled })}
        />
        <ToggleField
          label="Guest checkout"
          hint="Let customers order without an account."
          checked={draft.guestCheckoutEnabled}
          onChange={(guestCheckoutEnabled) => patch({ guestCheckoutEnabled })}
        />
        <ToggleField
          label="Maintenance mode"
          hint="Temporarily take the storefront offline."
          checked={draft.maintenanceMode}
          onChange={(maintenanceMode) => patch({ maintenanceMode })}
        />
      </Card>

      <Card title="Delivery configuration">
        <p className="mb-3 text-sm text-ink-500">
          Set charges and estimated delivery times per zone. Checkout calculates delivery dynamically based on customer location.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Inside Dhaka City — charge (৳)"
            type="number"
            min={0}
            value={String(draft.delivery.insideDhaka?.charge ?? 60)}
            onChange={(v) =>
              patch({
                delivery: {
                  ...draft.delivery,
                  insideDhaka: { ...(draft.delivery.insideDhaka || { name: "Inside Dhaka City", eta: "1–2 days" }), charge: Math.max(0, Number(v) || 0) },
                },
              })
            }
          />
          <TextField
            label="Inside Dhaka City — ETA"
            value={draft.delivery.insideDhaka?.eta ?? "1–2 days"}
            onChange={(v) =>
              patch({
                delivery: {
                  ...draft.delivery,
                  insideDhaka: { ...(draft.delivery.insideDhaka || { name: "Inside Dhaka City", charge: 60 }), eta: v },
                },
              })
            }
          />

          <div className="sm:col-span-2">
            <p className="rounded-xl border border-primary-100 bg-primary-50/50 p-3 text-xs text-ink-600">
              <span className="font-semibold text-primary-900">Dhaka Surrounding Area currently includes:</span>
              <br />
              • Savar
              <br />
              • Keraniganj
              <br />
              • Narayanganj
            </p>
          </div>

          <TextField
            label="Dhaka Surrounding Area — charge (৳)"
            type="number"
            min={0}
            value={String(draft.delivery.dhakaPeripheral?.charge ?? 100)}
            onChange={(v) =>
              patch({
                delivery: {
                  ...draft.delivery,
                  dhakaPeripheral: { ...(draft.delivery.dhakaPeripheral || { name: "Dhaka Surrounding Area", eta: "2–3 days" }), charge: Math.max(0, Number(v) || 0) },
                },
              })
            }
          />
          <TextField
            label="Dhaka Surrounding Area — ETA"
            value={draft.delivery.dhakaPeripheral?.eta ?? "2–3 days"}
            onChange={(v) =>
              patch({
                delivery: {
                  ...draft.delivery,
                  dhakaPeripheral: { ...(draft.delivery.dhakaPeripheral || { name: "Dhaka Surrounding Area", charge: 100 }), eta: v },
                },
              })
            }
          />

          <TextField
            label="Outside Dhaka — charge (৳)"
            type="number"
            min={0}
            value={String(draft.delivery.outsideDhaka?.charge ?? 130)}
            onChange={(v) =>
              patch({
                delivery: {
                  ...draft.delivery,
                  outsideDhaka: { ...(draft.delivery.outsideDhaka || { name: "Outside Dhaka", eta: "3–5 days" }), charge: Math.max(0, Number(v) || 0) },
                },
              })
            }
          />
          <TextField
            label="Outside Dhaka — ETA"
            value={draft.delivery.outsideDhaka?.eta ?? "3–5 days"}
            onChange={(v) =>
              patch({
                delivery: {
                  ...draft.delivery,
                  outsideDhaka: { ...(draft.delivery.outsideDhaka || { name: "Outside Dhaka", charge: 130 }), eta: v },
                },
              })
            }
          />
        </div>
        <ToggleField
          label="Same-day delivery (Dhaka)"
          hint="Show same-day delivery for eligible Dhaka areas."
          checked={draft.delivery.sameDayAvailable}
          onChange={(sameDayAvailable) =>
            patch({ delivery: { ...draft.delivery, sameDayAvailable } })
          }
        />
        {draft.delivery.sameDayAvailable && (
          <TextField
            label="Same-day ETA"
            value={draft.delivery.sameDayEta}
            onChange={(v) => patch({ delivery: { ...draft.delivery, sameDayEta: v } })}
          />
        )}
      </Card>

      <div className="flex justify-end gap-3 border-t border-gray-100 pt-5">
        <Button onClick={save}>Save Settings</Button>
      </div>

      <Card title="Danger zone">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-500">
            Reset all admin data (products, categories, brands, users, homepage, settings) back to
            the original demo content.
          </p>
          <Button variant="secondary" onClick={() => setResetOpen(true)}>
            Reset demo data
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={resetOpen}
        title="Reset all demo data?"
        description="This discards every change you've made in the admin panel and restores the original mock content."
        confirmLabel="Reset everything"
        danger
        onConfirm={() => {
          service.reset();
          setDraft(null);
          setResetOpen(false);
        }}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}
