"use client";

import { useId, useRef, useState } from "react";
import { Image as ImageIcon, ImagePlus, Loader2, X } from "lucide-react";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";
import { uploadMediaFileAction } from "@/app/actions/admin/mediaActions";
import type { ProductImageDraft } from "@/lib/admin/products";

interface ProductImageUploaderProps {
  images: ProductImageDraft[];
  onChange: (images: ProductImageDraft[]) => void;
  /** Validation error to display (e.g. "At least one product image is required"). */
  error?: string;
  /** Stable id on the outer container, for scrolling/focusing this section when it's the first invalid field. */
  id?: string;
}

/**
 * Image uploader & Media Library picker for product forms. Uploads go to
 * `uploadMediaFileAction`, which persists a real file and returns a real
 * URL — not a `blob:` preview URL, which only ever worked until the next
 * page reload.
 */
export default function ProductImageUploader({ images, onChange, error: validationError, id }: ProductImageUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError(null);
    const additions: ProductImageDraft[] = [];
    for (const file of Array.from(fileList)) {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadMediaFileAction(formData);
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

  function removeImage(id: string) {
    onChange(images.filter((image) => image.id !== id));
  }

  return (
    <div id={id} tabIndex={-1} className="flex flex-col gap-3 focus:outline-none">
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="text-sm font-medium text-ink-800">
          Product Images
        </label>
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
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:cursor-wait disabled:opacity-70 ${validationError ? "border-accent-500" : "border-gray-200"}`}
      >
        {uploading ? (
          <Loader2 className="size-6 animate-spin text-primary-600" aria-hidden="true" />
        ) : (
          <ImagePlus className="size-6 text-ink-400" aria-hidden="true" />
        )}
        <span className="text-sm font-medium text-ink-700">
          {uploading ? "Uploading…" : "Click to upload images"}
        </span>
        <span className="text-xs text-ink-400">
          Upload local file or pick from Media Library
        </span>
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
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {images.map((image) => (
            <li key={image.id} className="group relative aspect-square overflow-hidden rounded-lg border border-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- local/uploaded path outside next/image's optimizer allowlist */}
              <img src={image.url} alt={image.name || "Product image"} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(image.id)}
                aria-label={`Remove ${image.name || "product image"}`}
                className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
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
