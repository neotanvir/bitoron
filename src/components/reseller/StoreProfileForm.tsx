"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import Button from "@/components/ui/Button";
import TextField from "@/components/ui/TextField";
import {
  updateResellerProfileAction,
  type ResellerProfileData,
} from "@/app/actions/reseller/profileActions";

interface StoreProfileFormProps {
  initialProfile: ResellerProfileData;
}

interface Draft {
  storeName: string;
  storeSlug: string;
  storeDescription: string;
  whatsappNumber: string;
  facebookProfile: string;
  district: string;
  address: string;
  bkashNumber: string;
  nagadNumber: string;
  bankAccountDetails: string;
}

function toDraft(profile: ResellerProfileData): Draft {
  return {
    storeName: profile.storeName ?? "",
    storeSlug: profile.storeSlug ?? "",
    storeDescription: profile.storeDescription ?? "",
    whatsappNumber: profile.whatsappNumber ?? "",
    facebookProfile: profile.facebookProfile ?? "",
    district: profile.district ?? "",
    address: profile.address ?? "",
    bkashNumber: profile.bkashNumber ?? "",
    nagadNumber: profile.nagadNumber ?? "",
    bankAccountDetails: profile.bankAccountDetails ?? "",
  };
}

/**
 * Wires up `updateResellerProfileAction`/`getCurrentResellerProfileAction`
 * (already implemented server-side, previously never called from any UI —
 * see the Phase 2C-A follow-up audit) to a real form on the new reseller
 * Settings page.
 */
export default function StoreProfileForm({ initialProfile }: StoreProfileFormProps) {
  const [profile, setProfile] = useState(initialProfile);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initialProfile));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const isActive = profile.status === "ACTIVE";

  function patch(update: Partial<Draft>) {
    setSaved(false);
    setDraft((prev) => ({ ...prev, ...update }));
  }

  async function handleSubmit() {
    if (!isActive) return;
    setSaving(true);
    setFormError(null);
    const result = await updateResellerProfileAction(draft);
    setSaving(false);

    if (!result.success || !result.reseller) {
      setFormError(result.error ?? "Failed to update store profile.");
      return;
    }
    setProfile(result.reseller);
    setDraft(toDraft(result.reseller));
    setSaved(true);
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6">
      <div>
        <h2 className="text-base font-bold text-ink-900">Store profile</h2>
        <p className="mt-1 text-xs text-ink-500">
          Shown to customers on your storefront, and used for payouts.
        </p>
      </div>

      {!isActive && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
          Your reseller account is currently {profile.status.toLowerCase()} — store profile editing is disabled
          until it&rsquo;s active.
        </p>
      )}

      {formError && (
        <p role="alert" className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500">
          {formError}
        </p>
      )}

      {saved && (
        <p className="flex items-center gap-2 rounded-lg bg-success-500/10 px-3 py-2 text-sm font-medium text-success-600">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          Store profile updated.
        </p>
      )}

      <fieldset disabled={!isActive || saving} className="flex flex-col gap-4 disabled:opacity-60">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Store name" value={draft.storeName} onChange={(storeName) => patch({ storeName })} />
          <TextField label="Store URL slug" value={draft.storeSlug} onChange={(storeSlug) => patch({ storeSlug })} />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="storeDescription" className="text-sm font-medium text-ink-800">
            Store description
          </label>
          <textarea
            id="storeDescription"
            value={draft.storeDescription}
            onChange={(event) => patch({ storeDescription: event.target.value })}
            rows={3}
            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-ink-900 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="WhatsApp number"
            value={draft.whatsappNumber}
            onChange={(whatsappNumber) => patch({ whatsappNumber })}
            type="tel"
          />
          <TextField
            label="Facebook profile / page"
            value={draft.facebookProfile}
            onChange={(facebookProfile) => patch({ facebookProfile })}
          />
          <TextField label="District" value={draft.district} onChange={(district) => patch({ district })} />
          <TextField label="Address" value={draft.address} onChange={(address) => patch({ address })} />
        </div>

        <div className="border-t border-gray-100 pt-4">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-400">Payout details</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              label="bKash number"
              value={draft.bkashNumber}
              onChange={(bkashNumber) => patch({ bkashNumber })}
              type="tel"
            />
            <TextField
              label="Nagad number"
              value={draft.nagadNumber}
              onChange={(nagadNumber) => patch({ nagadNumber })}
              type="tel"
            />
            <TextField
              label="Bank account details"
              value={draft.bankAccountDetails}
              onChange={(bankAccountDetails) => patch({ bankAccountDetails })}
            />
          </div>
        </div>

        <div>
          <Button type="button" onClick={handleSubmit} loading={saving} disabled={saving}>
            Save store profile
          </Button>
        </div>
      </fieldset>
    </div>
  );
}
