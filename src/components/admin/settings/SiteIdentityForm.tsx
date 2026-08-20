"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { TextField } from "@/components/admin/form";
import { updateSiteIdentityAction } from "@/app/actions/admin/settingsActions";
import type { SiteIdentityInfo } from "@/lib/homepage/cmsSettings";
import { useToast } from "@/components/ui/ToastProvider";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";

interface SiteIdentityFormProps {
  initialIdentityInfo: SiteIdentityInfo;
}

export default function SiteIdentityForm({ initialIdentityInfo }: SiteIdentityFormProps) {
  const [isPending, startTransition] = useTransition();
  const { success, error: toastError } = useToast();

  const [storeName, setStoreName] = useState(initialIdentityInfo.storeName || "");
  const [tagline, setTagline] = useState(initialIdentityInfo.tagline || "");
  const [logoUrl, setLogoUrl] = useState(initialIdentityInfo.logoUrl || "");
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const res = await updateSiteIdentityAction({
        storeName: storeName.trim(),
        tagline: tagline.trim(),
        logoUrl: logoUrl.trim() || undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      success("Store identity saved successfully");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {errorMessage && (
        <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
          {errorMessage}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Store name"
          value={storeName}
          onChange={setStoreName}
          required
        />
        <TextField label="Tagline" value={tagline} onChange={setTagline} />
      </div>
      <TextField
        label="Logo URL"
        value={logoUrl}
        onChange={setLogoUrl}
        placeholder="/logo.svg"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={isPending}
          onClick={() => setMediaPickerOpen(true)}
        >
          Select from Media Library
        </Button>
        {logoUrl.trim() && (
          <>
            <span className="flex items-center gap-2 rounded-xl border border-gray-100 bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl.trim()}
                alt="Logo preview"
                className="h-9 w-auto max-w-[140px] object-contain"
              />
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={isPending}
              onClick={() => setLogoUrl("")}
            >
              Remove
            </Button>
          </>
        )}
      </div>
      <p className="text-xs text-ink-400">
        Stored in the database and used by the storefront header and footer. Leave empty to keep
        the text logo.
      </p>

      {mediaPickerOpen && (
        <MediaLibraryModal
          open
          onClose={() => setMediaPickerOpen(false)}
          onSelect={(asset) => {
            setLogoUrl(asset.url);
            setMediaPickerOpen(false);
          }}
          title="Select Logo Image"
        />
      )}

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving Store Identity…" : "Save Store Identity"}
        </Button>
      </div>
    </form>
  );
}
