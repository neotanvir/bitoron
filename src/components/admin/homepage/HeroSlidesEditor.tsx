"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, ArrowUp, ArrowDown, ImageIcon } from "lucide-react";
import Button from "@/components/ui/Button";
import { TextField, ToggleField } from "@/components/admin/form";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";
import { updateAdminHeroSlidesAction } from "@/app/actions/admin/homepageActions";
import type { HeroSlidesConfig, HeroSlideItem } from "@/lib/homepage/cmsSettings";
import { useToast } from "@/components/ui/ToastProvider";

interface HeroSlidesEditorProps {
  initialConfig: HeroSlidesConfig;
}

export default function HeroSlidesEditor({ initialConfig }: HeroSlidesEditorProps) {
  const [slides, setSlides] = useState<HeroSlideItem[]>(initialConfig.slides || []);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [activePickingTarget, setActivePickingTarget] = useState<{
    slideId: string;
    field: "desktop" | "mobile";
  } | null>(null);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { success, error: toastError } = useToast();

  function addSlide() {
    const nextPos = slides.length + 1;
    const newSlide: HeroSlideItem = {
      id: `slide-${Date.now()}`,
      title: `Hero Slide #${nextPos}`,
      desktopImageUrl: "",
      mobileImageUrl: "",
      href: "/products",
      enabled: true,
      position: nextPos,
    };
    setSlides([...slides, newSlide]);
  }

  function removeSlide(id: string) {
    const next = slides
      .filter((s) => s.id !== id)
      .map((s, index) => ({ ...s, position: index + 1 }));
    setSlides(next);
  }

  function updateSlide(id: string, patch: Partial<HeroSlideItem>) {
    setSlides(slides.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function moveSlide(index: number, direction: "up" | "down") {
    if (
      (direction === "up" && index === 0) ||
      (direction === "down" && index === slides.length - 1)
    ) {
      return;
    }
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    const next = [...slides];
    const temp = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = temp;

    // Recalculate positions
    setSlides(next.map((s, i) => ({ ...s, position: i + 1 })));
  }

  function openImagePicker(slideId: string, field: "desktop" | "mobile") {
    setActivePickingTarget({ slideId, field });
    setMediaPickerOpen(true);
  }

  function handleSelectMediaAsset(url: string) {
    if (!activePickingTarget) return;
    const { slideId, field } = activePickingTarget;
    if (field === "desktop") {
      updateSlide(slideId, { desktopImageUrl: url });
    } else {
      updateSlide(slideId, { mobileImageUrl: url });
    }
    setMediaPickerOpen(false);
    setActivePickingTarget(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    // Validate: each slide must have a desktopImageUrl
    for (const s of slides) {
      if (!s.desktopImageUrl?.trim()) {
        setErrorMessage(`Slide "${s.title || s.id}" requires a Desktop Image URL.`);
        return;
      }
    }

    startTransition(async () => {
      const res = await updateAdminHeroSlidesAction({ slides });
      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      success("Header Slider configuration saved successfully");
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
          Manage homepage top hero slides. If no custom slides are active, the default hero banner is displayed.
        </p>
        <Button type="button" variant="secondary" onClick={addSlide} className="h-9 px-3 text-xs">
          <Plus className="size-4" aria-hidden="true" />
          Add Slide
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            className={`flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 transition-opacity ${
              slide.enabled ? "" : "opacity-60"
            }`}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveSlide(index, "up")}
                    disabled={index === 0}
                    aria-label="Move slide up"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(index, "down")}
                    disabled={index === slides.length - 1}
                    aria-label="Move slide down"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <span className="text-xs font-bold text-ink-900">
                  Slide #{index + 1}: {slide.title || "Untitled Slide"}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ToggleField
                  label="Active"
                  checked={slide.enabled}
                  onChange={(val) => updateSlide(slide.id, { enabled: val })}
                />
                <button
                  type="button"
                  onClick={() => removeSlide(slide.id)}
                  aria-label="Delete slide"
                  className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Slide Title (Optional)"
                value={slide.title || ""}
                onChange={(val) => updateSlide(slide.id, { title: val })}
                placeholder="e.g. Next-Gen Electronics Mega Sale"
              />
              <TextField
                label="Destination Link URL (Optional)"
                value={slide.href || ""}
                onChange={(val) => updateSlide(slide.id, { href: val })}
                placeholder="e.g. /products or /categories/electronics"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-800">
                  Desktop Image — Recommended 1920 × 800 px
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={slide.desktopImageUrl}
                    onChange={(e) => updateSlide(slide.id, { desktopImageUrl: e.target.value })}
                    className="h-10 flex-1 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                    required
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => openImagePicker(slide.id, "desktop")}
                    className="h-10 px-3 text-xs"
                  >
                    <ImageIcon className="size-3.5" aria-hidden="true" />
                    Select
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-ink-800">
                  Mobile Image — Recommended 1080 × 1200 px (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={slide.mobileImageUrl || ""}
                    onChange={(e) => updateSlide(slide.id, { mobileImageUrl: e.target.value })}
                    placeholder="If empty, slide will be excluded on mobile"
                    className="h-10 flex-1 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => openImagePicker(slide.id, "mobile")}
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
          {isPending ? "Saving Slider…" : "Save Slider Configuration"}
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
