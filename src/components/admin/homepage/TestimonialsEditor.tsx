"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/Button";
import { TextField, TextareaField, ToggleField } from "@/components/admin/form";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";
import { updateAdminTestimonialsAction } from "@/app/actions/admin/homepageActions";
import type { TestimonialItem, TestimonialsConfig } from "@/lib/homepage/cmsSettings";
import { useToast } from "@/components/ui/ToastProvider";
import { ArrowDown, ArrowUp, Image as ImageIcon, Plus, Trash2 } from "lucide-react";

interface TestimonialsEditorProps {
  initialConfig: TestimonialsConfig;
}

export default function TestimonialsEditor({ initialConfig }: TestimonialsEditorProps) {
  const [isPending, startTransition] = useTransition();
  const { success, error: toastError } = useToast();

  const [testimonials, setTestimonials] = useState<TestimonialItem[]>(
    [...(initialConfig.testimonials || [])].sort((a, b) => a.position - b.position),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Media picker state
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [activePickingId, setActivePickingId] = useState<string | null>(null);

  function addTestimonial() {
    const newId = `test-${Date.now()}`;
    const newTestimonial: TestimonialItem = {
      id: newId,
      name: "New Partner Name",
      role: "Verified Reseller",
      quote: "Excellent product quality and fast delivery all over Bangladesh!",
      avatarUrl: "",
      rating: 5,
      sourceType: "Reseller",
      verified: true,
      enabled: true,
      position: testimonials.length + 1,
    };
    setTestimonials((prev) => [...prev, newTestimonial]);
  }

  function updateTestimonial(id: string, updates: Partial<TestimonialItem>) {
    setTestimonials((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t)),
    );
  }

  function removeTestimonial(id: string) {
    setTestimonials((prev) => prev.filter((t) => t.id !== id));
  }

  function moveTestimonial(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= testimonials.length) return;

    const newArr = [...testimonials];
    const temp = newArr[index];
    newArr[index] = newArr[targetIndex];
    newArr[targetIndex] = temp;

    const reordered = newArr.map((t, i) => ({ ...t, position: i + 1 }));
    setTestimonials(reordered);
  }

  function openAvatarPicker(id: string) {
    setActivePickingId(id);
    setMediaPickerOpen(true);
  }

  function handleSelectMediaAsset(url: string) {
    if (activePickingId) {
      updateTestimonial(activePickingId, { avatarUrl: url });
    }
    setMediaPickerOpen(false);
    setActivePickingId(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    for (const t of testimonials) {
      if (!t.name?.trim() || !t.quote?.trim()) {
        setErrorMessage("All testimonials must have both a Person Name and Feedback Quote.");
        return;
      }
    }

    startTransition(async () => {
      const res = await updateAdminTestimonialsAction({ testimonials });
      if (!res.success) {
        setErrorMessage(res.error);
        toastError(res.error);
        return;
      }

      success("Testimonials saved successfully");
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
          Add and manage authentic customer or reseller feedback cards shown on the homepage.
        </p>
        <Button type="button" variant="secondary" onClick={addTestimonial} className="h-9 px-3 text-xs">
          <Plus className="size-4" aria-hidden="true" />
          Add Testimonial
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {testimonials.map((t, index) => (
          <div
            key={t.id}
            className={`flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 transition-opacity ${
              t.enabled ? "" : "opacity-60"
            }`}
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => moveTestimonial(index, "up")}
                    disabled={index === 0}
                    aria-label="Move testimonial up"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTestimonial(index, "down")}
                    disabled={index === testimonials.length - 1}
                    aria-label="Move testimonial down"
                    className="flex size-7 items-center justify-center rounded-md border border-gray-200 text-ink-500 hover:bg-gray-50 disabled:opacity-30"
                  >
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <span className="text-xs font-bold text-ink-900">
                  Testimonial #{index + 1}: {t.name || "Untitled"}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <ToggleField
                  label="Verified Badge"
                  checked={t.verified}
                  onChange={(val) => updateTestimonial(t.id, { verified: val })}
                />
                <ToggleField
                  label="Active"
                  checked={t.enabled}
                  onChange={(val) => updateTestimonial(t.id, { enabled: val })}
                />
                <button
                  type="button"
                  onClick={() => removeTestimonial(t.id)}
                  aria-label="Delete testimonial"
                  className="rounded-lg bg-red-50 p-2 text-red-600 hover:bg-red-100"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <TextField
                label="Person Name"
                value={t.name}
                onChange={(val) => updateTestimonial(t.id, { name: val })}
                placeholder="e.g. Tanvir Ahmed"
                required
              />
              <TextField
                label="Role / Store Name"
                value={t.role}
                onChange={(val) => updateTestimonial(t.id, { role: val })}
                placeholder="e.g. Top Reseller Partner"
                required
              />
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`rating-${t.id}`} className="text-xs font-semibold text-ink-800">
                  Rating (1 to 5 Stars)
                </label>
                <select
                  id={`rating-${t.id}`}
                  value={t.rating.toString()}
                  onChange={(e) => updateTestimonial(t.id, { rating: Number(e.target.value) })}
                  className="h-10 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                >
                  <option value="5">⭐⭐⭐⭐⭐ (5 Stars)</option>
                  <option value="4">⭐⭐⭐⭐ (4 Stars)</option>
                  <option value="3">⭐⭐⭐ (3 Stars)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-ink-800">Profile Photo / Avatar Image (Optional)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={t.avatarUrl || ""}
                  onChange={(e) => updateTestimonial(t.id, { avatarUrl: e.target.value })}
                  placeholder="URL to profile avatar image or select from Media Library"
                  className="h-10 flex-1 rounded-xl border border-gray-200 px-3 text-xs text-ink-900"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => openAvatarPicker(t.id)}
                  className="h-10 px-3 text-xs"
                >
                  <ImageIcon className="size-3.5" aria-hidden="true" />
                  Select Avatar
                </Button>
              </div>
            </div>

            <TextareaField
              label="Feedback Text / Review Quote"
              value={t.quote}
              onChange={(val) => updateTestimonial(t.id, { quote: val })}
              rows={3}
              placeholder="Enter authentic customer or reseller feedback..."
              required
            />
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving Testimonials…" : "Save Testimonials Configuration"}
        </Button>
      </div>

      {mediaPickerOpen && (
        <MediaLibraryModal
          open
          onClose={() => {
            setMediaPickerOpen(false);
            setActivePickingId(null);
          }}
          onSelect={(asset) => handleSelectMediaAsset(asset.url)}
        />
      )}
    </form>
  );
}
