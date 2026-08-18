"use client";

import { useId, useEffect, useRef, useState } from "react";
import {
  Folder,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Star,
  ArrowLeft,
  ArrowRight,
  X,
  Clipboard,
  RefreshCw,
  ExternalLink,
  GripVertical,
} from "lucide-react";
import MediaLibraryModal from "@/components/admin/media/MediaLibraryModal";
import {
  uploadMediaFileAction,
  uploadProductImageAction,
  getProductMediaFolderAction,
} from "@/app/actions/admin/mediaActions";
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
 * Product Gallery Pro for product forms (Stage 3E).
 * Includes product-specific Cloudinary folders (`bitoron/products/{productId}`),
 * Primary Image ⭐ position 0 badge & set-primary action, in-place image replacement,
 * clipboard copy & paste (Ctrl + V), folder shortcut link to Media Library,
 * and drag-and-drop / manual position reordering.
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
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryFolderFilter, setLibraryFolderFilter] = useState<string | undefined>(undefined);
  const [libraryFolderId, setLibraryFolderId] = useState<string | undefined>(undefined);
  const [libraryTitle, setLibraryTitle] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Stage 3F: the product's registered MediaFolder is the display source of
  // truth (friendly name + immutable path). Falls back to the raw composition
  // for draft products that have no registration yet.
  const [mediaFolder, setMediaFolder] = useState<{ id: string; displayName: string; cloudinaryFolder: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    setMediaFolder(null);
    if (!productId) return;
    getProductMediaFolderAction(productId).then((res) => {
      if (!cancelled && res.success) setMediaFolder(res.folder);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const folderPath = mediaFolder?.cloudinaryFolder ?? (productId ? `bitoron/products/${productId}` : "bitoron/media");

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

  async function handleReplaceFile(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || replacingIndex === null) return;
    setUploading(true);
    setError(null);

    const file = fileList[0];
    const formData = new FormData();
    formData.append("file", file);

    const result = productId
      ? await uploadProductImageAction(formData, productId)
      : await uploadMediaFileAction(formData);

    if (result.success) {
      const updated = [...images];
      updated[replacingIndex] = {
        ...updated[replacingIndex],
        url: result.url,
        name: result.name,
        mediaAssetId: result.mediaAssetId,
      };
      onChange(updated);
    } else {
      setError(result.error);
    }

    setReplacingIndex(null);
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

  function triggerClipboardPasteButton() {
    navigator.clipboard
      ?.read?.()
      .then(async (items) => {
        const files: File[] = [];
        for (const item of items) {
          const imageType = item.types.find((t) => t.startsWith("image/"));
          if (imageType) {
            const blob = await item.getType(imageType);
            const extension = imageType.split("/")[1] || "png";
            files.push(
              new File([blob], `pasted_image_${Date.now()}.${extension}`, { type: imageType })
            );
          }
        }
        if (files.length > 0) {
          const dataTransfer = new DataTransfer();
          files.forEach((f) => dataTransfer.items.add(f));
          await handleFiles(dataTransfer.files);
        } else {
          setError("No image found on clipboard. Try pressing Ctrl + V while focused on the gallery.");
        }
      })
      .catch(() => {
        setError("Clipboard access restricted. Press Ctrl + V anywhere on the uploader to paste.");
      });
  }

  function removeImage(idToRemove: string) {
    onChange(images.filter((image) => image.id !== idToRemove));
  }

  function setPrimaryImage(index: number) {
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

  function triggerReplace(index: number) {
    setReplacingIndex(index);
    replaceInputRef.current?.click();
  }

  function openFolderInMediaLibrary() {
    // Stage 3F: prefer the registered MediaFolder (friendly title + id-based
    // server-side filtering); fall back to the raw path lock.
    if (mediaFolder) {
      setLibraryFolderId(mediaFolder.id);
      setLibraryFolderFilter(undefined);
      setLibraryTitle(`Select Images from ${mediaFolder.displayName}`);
    } else {
      setLibraryFolderId(undefined);
      setLibraryFolderFilter(folderPath);
      setLibraryTitle(undefined);
    }
    setLibraryOpen(true);
  }

  function openFullMediaLibrary() {
    setLibraryFolderId(undefined);
    setLibraryFolderFilter(undefined);
    setLibraryTitle(undefined);
    setLibraryOpen(true);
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
          <button
            type="button"
            onClick={openFolderInMediaLibrary}
            title="Click to view product folder in Media Library"
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-100 px-2 py-0.5 font-mono text-[11px] text-ink-700 hover:bg-primary-50 hover:text-primary-600 transition-colors"
          >
            <Folder className="size-3 text-ink-400" aria-hidden="true" />
            {folderPath}
            <ExternalLink className="size-3" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={triggerClipboardPasteButton}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-ink-700 hover:bg-gray-50"
          >
            <Clipboard className="size-3.5 text-primary-600" aria-hidden="true" />
            Paste Image
          </button>

          <button
            type="button"
            onClick={openFullMediaLibrary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-primary-600 hover:bg-gray-50"
          >
            <ImageIcon className="size-3.5" aria-hidden="true" />
            Media Library
          </button>
        </div>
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
            Press <kbd className="rounded bg-gray-100 px-1 py-0.5 font-mono text-[10px] text-ink-700">Ctrl + V</kbd> anywhere to paste from clipboard
          </span>
        </div>
      </button>

      {/* Hidden File Inputs */}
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
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          handleReplaceFile(event.target.files);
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

              {/* Drag Handle Overlay */}
              <div className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100 cursor-grab active:cursor-grabbing">
                <GripVertical className="size-3.5" aria-hidden="true" />
              </div>

              {/* Primary Image Badge ⭐ */}
              {index === 0 ? (
                <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                  <Star className="size-3 fill-current" aria-hidden="true" />
                  Primary
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setPrimaryImage(index)}
                  title="Set as Primary Image (Position 0)"
                  className="absolute left-1.5 top-1.5 hidden items-center gap-1 rounded-md bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover:flex group-hover:opacity-100 hover:bg-amber-600"
                >
                  <Star className="size-3" aria-hidden="true" />
                  Set Primary
                </button>
              )}

              {/* Card Controls Bar */}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/75 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <div className="flex items-center gap-1">
                  {index > 0 && (
                    <button
                      type="button"
                      onClick={() => moveImage(index, index - 1)}
                      title="Move left"
                      className="rounded p-1 hover:bg-white/20"
                    >
                      <ArrowLeft className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                  {index < images.length - 1 && (
                    <button
                      type="button"
                      onClick={() => moveImage(index, index + 1)}
                      title="Move right"
                      className="rounded p-1 hover:bg-white/20"
                    >
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => triggerReplace(index)}
                    title="Replace image file"
                    className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium bg-white/20 hover:bg-white/30"
                  >
                    <RefreshCw className="size-3" aria-hidden="true" />
                    Replace
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  title={`Remove ${image.name || "product image"}`}
                  className="rounded p-1 text-white hover:bg-red-600"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Media Library Modal Picker */}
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
        folder={libraryFolderFilter}
        folderId={libraryFolderId}
        title={libraryTitle ?? (libraryFolderFilter ? `Select Images from ${libraryFolderFilter}` : "Select Product Images")}
      />
    </div>
  );
}
