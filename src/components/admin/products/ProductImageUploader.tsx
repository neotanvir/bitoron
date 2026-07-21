"use client";

import { useEffect, useId, useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import type { ProductImageDraft } from "@/lib/admin/products";

interface ProductImageUploaderProps {
  images: ProductImageDraft[];
  onChange: (images: ProductImageDraft[]) => void;
}

/**
 * Mock image uploader: lets the user pick real local files and preview them
 * via `URL.createObjectURL`, but never uploads anywhere — there is no storage
 * backend yet (see the changelog / future Prisma integration notes). Images
 * only exist in this form's local state until a real upload target exists.
 */
export default function ProductImageUploader({ images, onChange }: ProductImageUploaderProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrls = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const additions: ProductImageDraft[] = Array.from(fileList).map((file) => {
      const url = URL.createObjectURL(file);
      objectUrls.current.add(url);
      return { id: `img_${crypto.randomUUID()}`, url, name: file.name };
    });
    onChange([...images, ...additions]);
  }

  function removeImage(id: string) {
    const target = images.find((image) => image.id === id);
    if (target) {
      URL.revokeObjectURL(target.url);
      objectUrls.current.delete(target.url);
    }
    onChange(images.filter((image) => image.id !== id));
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={inputId} className="text-sm font-medium text-ink-800">
        Images
      </label>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 px-6 py-8 text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        <ImagePlus className="size-6 text-ink-400" aria-hidden="true" />
        <span className="text-sm font-medium text-ink-700">
          Click to upload images
        </span>
        <span className="text-xs text-ink-400">
          Preview only — nothing is uploaded yet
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

      {images.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {images.map((image) => (
            <li key={image.id} className="group relative aspect-square overflow-hidden rounded-lg border border-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview, next/image cannot optimize it */}
              <img src={image.url} alt={image.name} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(image.id)}
                aria-label={`Remove ${image.name}`}
                className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
