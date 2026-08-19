"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { TextField, ToggleField } from "@/components/admin/form";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";
import { updateAdminPromoBannersAction } from "@/app/actions/admin/homepageActions";
import type { PromoBannerItem, PromoBannersConfig } from "@/lib/homepage/cmsSettings";
import { useToast } from "@/components/ui/ToastProvider";
import { ArrowDown, ArrowUp, Image as ImageIcon, Plus, Trash2 } from "lucide-react";

interface PromoBannersEditorProps {
  initialConfig: PromoBannersConfig;
}

export default function PromoBannersEditor({ initialConfig }: PromoBannersEditorProps) {
  const [isPending, startTransition] = useTransition();
  const { success, error: toastError } = useToast();

  const [banners, setBanners] = useState<PromoBannerItem[]>(
    [...(initialConfig.banners || [])].sort((a, b) => a.position - b.position),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Media Library picker state
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [activePickingTarget, setActivePickingTarget] = useState<{
    bannerId: string;
    field: "desktop" | "mobile";
  } | null>(null);

  function addBanner() {
    const newId = `banner-${Date.now()}`;
    const newBanner: PromoBannerItem = {
      id: newId,
      title: `Banner ${banners.length + 1}`,
      desktopImageUrl: "/banners/electronics-sale.svg",
      mobileImageUrl: "/banners/electronics-sale.svg",
      href: "/products",
      enabled: true,
      position: banners.length + 1,
    };
    setBanners((prev) => [...prev, newBanner]);
  }

  function updateBanner(id: string, updates: Partial<PromoBannerItem>) {
    setBanners((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updates } : b)),
    );
  }

  function removeBanner(id: string) {
    setBanners((prev) => prev.filter((b) => b.id !== id));
  }

  function moveBanner(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= banners.length) return;

    const newArr = [...banners];
    const temp = newArr[index];
    newArr[index] = newArr[targetIndex];
    newArr[targetIndex] = temp;

    // re-assign positions
    const reordered = newArr.map((b, i) => ({ ...b, position: i + 1 }));
    setBanners(reordered);
  }

  function openImagePicker(bannerId: string, field: "desktop" | "mobile") {
    setActivePickingTarget({ bannerId, field });
    setMediaPickerOpen(true);
  }

  function handleSelectMediaAsset(url: string) {
    if (!activePickingTarget) return;
    const { bannerId, field } = activePickingTarget;
    if (field === "desktop") {
      updateBanner(bannerId, { desktopImageUrl: url });
    } else {
      updateBanner(bannerId, { mobileImageUrl: url });
    }
    setMediaPickerOpen(false);
    setActivePickingTarget(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    // Validate
    for (const b of banners) {
      if (!b.desktopImageUrl?.trim()) {
        setErrorMessage(`Banner "${b.title || b.id}" requires a Desktop Image URL.`);
        return;
      }
      if (!b.href?.trim()) {
        setErrorMessage(`Banner "${b.title || b.id}" requires a Destination Link URL.`);
        return;
      }
    }

    startTransition(async () => {
      const res = await updateAdminPromoBannersAction({ banners });
      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      success("Homepage promotional banners updated successfully");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {errorMessage && (
        <div className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-600">
          {errorMessage}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-xs text-ink-500">
          Manage hero & promotional banners shown on the homepage.
        </p>
        <Button type="button" variant="secondary" onClick={addBanner} className="h-9 px-3 text-xs">
          <Plus className="size-4" aria-hidden="true" />
          Add Banner
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {banners.map((banner, index) => (
          <div
            key={banner.id}
            className={`flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 transition-opacity ${
              banner.enabled ? "" : "opacity-60"
            }`}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveBanner(index, "up")}
                    disabled={index === 0}
                    aria-label="Move banner up"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBanner(index, "down")}
                    disabled={index === banners.length - 1}
                    aria-label="Move banner down"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <span className="text-xs font-bold text-ink-900">
                  Banner #{index + 1}: {banner.title || "Untitled Banner"}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ToggleField
                  label="Active"
                  checked={banner.enabled}
                  onChange={(val) => updateBanner(banner.id, { enabled: val })}
                />
                <button
                  type="button"
                  onClick={() => removeBanner(banner.id)}
                  aria-label="Delete banner"
                  className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Banner Title (Optional)"
                value={banner.title || ""}
                onChange={(val) => updateBanner(banner.id, { title: val })}
                placeholder="e.g. Electronics Super Sale"
              />
              <TextField
                label="Destination Link URL"
                value={banner.href}
                onChange={(val) => updateBanner(banner.id, { href: val })}
                placeholder="e.g. /products?category=electronics"
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-800">
                  Desktop Image (Recommended 1920×600 or 800×300)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={banner.desktopImageUrl}
                    onChange={(e) => updateBanner(banner.id, { desktopImageUrl: e.target.value })}
                    className="h-10 flex-1 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                    required
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => openImagePicker(banner.id, "desktop")}
                    className="h-10 px-3 text-xs"
                  >
                    <ImageIcon className="size-3.5" aria-hidden="true" />
                    Select
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-800">
                  Mobile Image (Recommended 800×1000 — Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={banner.mobileImageUrl || ""}
                    onChange={(e) => updateBanner(banner.id, { mobileImageUrl: e.target.value })}
                    placeholder="Falls back to desktop image if empty"
                    className="h-10 flex-1 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => openImagePicker(banner.id, "mobile")}
                    className="h-10 px-3 text-xs"
                  >
                    <ImageIcon className="size-3.5" aria-hidden="true" />
                    Select
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving Banners…" : "Save Banners Configuration"}
        </Button>
      </div>

      {/* Media Library Picker Modal */}
      {mediaPickerOpen && (
        <MediaLibraryModal
          open
          onClose={() => {
            setMediaPickerOpen(false);
            setActivePickingTarget(null);
          }}
          onSelect={(asset) => handleSelectMediaAsset(asset.url)}
        />
      )}
    </form>
  );
}
