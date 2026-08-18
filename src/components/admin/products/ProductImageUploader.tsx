"use client";

import { useId, useRef, useState } from "react";
import { Folder, Image as ImageIcon, ImagePlus, Loader2, Star, ArrowLeft, ArrowRight, X, Clipboard } from "lucide-react";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";
import { uploadMediaFileAction, uploadProductImageAction } from "@/app/actions/admin/mediaActions";
import type { ProductImageDraft } from "@/lib/admin/products";

interface ProductImageUploaderProps {
  images: ProductImageDraft[];
  onChange: (images: ProductImageDraft[]) => void;
  /** Product ID for targeting product-specific folder `bitoron/products/{productId}`. */
  productId?: string;
  /** Validation error to display (e.g. "At least one product image is required"). */
  error?: string;
  /** Stable id on the outer container, for scrolling/focusing this section when it's the first invalid field. */
  id?: string;
}

/**
 * Advanced Product Image Manager for product forms (Stage 3C).
 * Uploads go to `bitoron/products/{productId}` via `uploadProductImageAction`.
 * Supports direct file upload, clipboard paste (Ctrl + V), media library picking,
 * and drag-and-drop/button reordering with Main Image badge indicator.
 */
export default function ProductImageUploader({
  images,
  onChange,
  productId,
  error: validationError,
  id,
}: ProductImageUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const folderPath = productId ? `bitoron/products/${productId}` : "bitoron/media";

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError(null);
    const additions: ProductImageDraft[] = [];

    for (const file of Array.from(fileList)) {
      const formData = new FormData();
      formData.append("file", file);

      const result = productId
        ? await uploadProductImageAction(formData, productId)
        : await uploadMediaFileAction(formData);

      if (result.success) {
        additions.push({
          id: `img_${crypto.randomUUID()}`,
          url: result.url,
          name: result.name,
          mediaAssetId: result.mediaAssetId,
        });
      } else {
        setError(result.error);
      }
    }

    if (additions.length > 0) onChange([...images, ...additions]);
    setUploading(false);
  }

  async function handlePaste(event: React.ClipboardEvent<HTMLDivElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;

    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          const extension = file.type.split("/")[1] || "png";
          const renamedFile = new File([file], `pasted_image_${Date.now()}_${i}.${extension}`, {
            type: file.type,
          });
          files.push(renamedFile);
        }
      }
    }

    if (files.length > 0) {
      event.preventDefault();
      const dataTransfer = new DataTransfer();
      files.forEach((f) => dataTransfer.items.add(f));
      await handleFiles(dataTransfer.files);
    }
  }

  function removeImage(idToRemove: string) {
    onChange(images.filter((image) => image.id !== idToRemove));
  }

  function setMainImage(index: number) {
    if (index <= 0 || index >= images.length) return;
    const item = images[index];
    const next = [item, ...images.filter((_, idx) => idx !== index)];
    onChange(next);
  }

  function moveImage(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= images.length) return;
    const updated = [...images];
    const [movedItem] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, movedItem);
    onChange(updated);
  }

  // HTML5 Drag and drop handlers
  function handleDragStart(index: number) {
    setDraggedIndex(index);
  }

  function handleDragOver(event: React.DragEvent<HTMLLIElement>, index: number) {
    event.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    moveImage(draggedIndex, index);
    setDraggedIndex(index);
  }

  function handleDragEnd() {
    setDraggedIndex(null);
  }

  return (
    <div
      id={id}
      tabIndex={-1}
      onPaste={handlePaste}
      className="flex flex-col gap-3 focus:outline-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="text-sm font-medium text-ink-800">
            Product Images
          </label>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-ink-600">
            <Folder className="size-3 text-ink-400" aria-hidden="true" />
            {folderPath}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLibraryOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-primary-600 hover:bg-gray-50"
        >
          <ImageIcon className="size-3.5" aria-hidden="true" />
          Choose from Media Library
        </button>
      </div>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-wait disabled:opacity-70 ${
          validationError ? "border-accent-500" : "border-gray-200"
        }`}
      >
        {uploading ? (
          <Loader2 className="size-6 animate-spin text-primary-600" aria-hidden="true" />
        ) : (
          <ImagePlus className="size-6 text-ink-400" aria-hidden="true" />
        )}
        <span className="text-sm font-medium text-ink-700">
          {uploading ? "Uploading to Cloudinary…" : "Click or Drag to Upload Images"}
        </span>
        <div className="flex items-center gap-2 text-xs text-ink-400">
          <span className="inline-flex items-center gap-1">
            <Clipboard className="size-3 text-primary-600" aria-hidden="true" />
            Press <kbd className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[10px] text-ink-700">Ctrl + V</kbd> to paste image from clipboard
          </span>
        </div>
      </button>

      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(event) => {
          handleFiles(event.target.files);
          event.target.value = "";
        }}
      />
      {error && <p className="text-xs font-medium text-accent-500">{error}</p>}
      {validationError && <p className="text-xs font-medium text-accent-500">{validationError}</p>}

      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((image, index) => (
            <li
              key={image.id}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className={`group relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-50 transition-all ${
                draggedIndex === index ? "opacity-50 shadow-md ring-2 ring-primary-500" : ""
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt={image.name || "Product image"} className="size-full object-cover" />

              {/* Main Image Badge */}
              {index === 0 ? (
                <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                  <Star className="size-3 fill-current" aria-hidden="true" />
                  Main
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setMainImage(index)}
                  title="Set as Main Image"
                  className="absolute left-1.5 top-1.5 hidden items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:flex group-hover:opacity-100 hover:bg-amber-600"
                >
                  <Star className="size-3" aria-hidden="true" />
                  Make Main
                </button>
              )}

              {/* Controls bar */}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <div className="flex gap-0.5">
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={() => moveImage(index, index - 1)}
                      aria-label="Move left"
                      className="rounded p-1 hover:bg-white/20"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                  {index < images.length - 1 && (
                    <button
                      type="button"
                      onClick={() => moveImage(index, index + 1)}
                      aria-label="Move right"
                      className="rounded p-1 hover:bg-white/20"
                    >
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  aria-label={`Remove ${image.name || "product image"}`}
                  className="rounded p-1 hover:bg-red-600"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <MediaLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onSelectMultiple={(assets) => {
          onChange([
            ...images,
            ...assets.map((asset) => ({
              id: `med_${asset.id}`,
              url: asset.url,
              name: asset.name,
              mediaAssetId: asset.mediaAssetId,
            })),
          ]);
        }}
        multiple
        folder="Products"
        title="Select Product Images"
      />
    </div>
  );
}
