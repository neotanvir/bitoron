"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Check,
  Copy,
  Eye,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import Button from "@/components/ui/Button";
import { useAdminService, useAdminToast, useMedia } from "@/lib/admin/store";
import type { MediaAsset } from "@/lib/admin/store";

interface MediaLibraryProps {
  /**
   * Called when an asset is picked. When provided, the library renders a
   * "Select" affordance per asset (for use inside product/category editors).
   * Omit for the standalone media-page mode (manage-only).
   */
  onSelect?: (asset: MediaAsset) => void;
  /** Restrict the view to a single folder (album). Empty = all folders. */
  folder?: string;
}

/**
 * Reusable Admin Media Library. Features: responsive grid gallery, search,
 * folder filter, upload-area (drag & drop UI — mock add via object URLs),
 * preview modal, copy-image-URL, single + multi-select, and bulk delete.
 *
 * Reads from / writes to the shared admin store (`useMedia` / `useAdminService`),
 * so it stays in sync everywhere it's mounted. Designed to be embedded in
 * product/category/brand/banner editors via `onSelect`, or used standalone on
 * `/admin/media`.
 */
export default function MediaLibrary({ onSelect, folder }: MediaLibraryProps) {
  const media = useMedia();
  const service = useAdminService();
  const notify = useAdminToast();

  const [search, setSearch] = useState("");
  const [activeFolder, setActiveFolder] = useState(folder ?? "All");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<MediaAsset | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState<{
    ids: string[];
    title: string;
    confirmLabel: string;
    usageCount?: number;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const folders = useMemo(() => {
    const set = new Set(media.map((asset) => asset.folder));
    return ["All", ...Array.from(set).sort()];
  }, [media]);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return media
      .filter((asset) => (activeFolder === "All" ? true : asset.folder === activeFolder))
      .filter((asset) => (query ? asset.name.toLowerCase().includes(query) : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [media, search, activeFolder]);

  function toggleSelect(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
  }

  async function copyUrl(asset: MediaAsset) {
    try {
      await navigator.clipboard.writeText(asset.url);
      setCopiedId(asset.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setCopiedId(null);
    }
  }

  /** Mock upload: turns dropped/selected files into asset entries via object URLs. */
  function handleFiles(files: FileList | null) {
    if (!files) return;
    Array.from(files).forEach((file) => {
      const url = URL.createObjectURL(file);
      service.media.create({
        url,
        name: file.name,
        mimeType: file.type || "image/*",
        size: file.size,
        folder: folder ?? "Uploads",
      });
    });
  }

  function handleBulkDelete() {
    const count = selected.size;
    setDeletePending({
      ids: Array.from(selected),
      title: count === 1 ? "Delete Image?" : `Delete ${count} Images?`,
      confirmLabel: count === 1 ? "Delete Image" : `Delete ${count} Images`,
    });
  }

  function handleDeleteOne(asset: MediaAsset) {
    setDeletePending({
      ids: [asset.id],
      title: "Delete Image?",
      confirmLabel: "Delete Image",
    });
  }

  async function confirmDelete() {
    if (!deletePending || isDeleting) return;
    setIsDeleting(true);
    try {
      const idsToDelete = deletePending.ids;
      service.media.remove(idsToDelete);
      notify(
        idsToDelete.length === 1
          ? "Image deleted successfully"
          : `${idsToDelete.length} images deleted successfully`,
        "success"
      );
      if (preview && idsToDelete.includes(preview.id)) {
        setPreview(null);
      }
      clearSelection();
    } catch {
      notify("Failed to delete image", "info");
    } finally {
      setIsDeleting(false);
      setDeletePending(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search media…"
            aria-label="Search media"
            className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-ink-900 placeholder:text-ink-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {folders.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setActiveFolder(f)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeFolder === f
                  ? "bg-primary-600 text-white"
                  : "border border-gray-200 text-ink-600 hover:bg-gray-50"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Upload area (drag & drop UI) */}
      <label
        htmlFor="media-upload"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFiles(event.dataTransfer.files);
        }}
        className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/60 px-4 py-6 text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40"
      >
        <Upload className="size-5 text-primary-600" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink-800">Drag & drop images here, or click to upload</p>
        <p className="text-xs text-ink-400">PNG, JPG, SVG · mock upload (object URL)</p>
        <input
          ref={fileInputRef}
          id="media-upload"
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={(event) => handleFiles(event.target.files)}
        />
      </label>

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="flex items-center justify-between rounded-xl bg-primary-50/70 px-4 py-2.5 text-sm">
          <span className="font-medium text-primary-700">{selected.size} selected</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-full px-3 py-1.5 text-xs font-semibold text-ink-600 hover:bg-white"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-500/90"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Delete selected
            </button>
          </div>
        </div>
      )}

      {/* Grid gallery */}
      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-ink-400">No media found.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {rows.map((asset) => {
            const isSelected = selected.has(asset.id);
            return (
              <li
                key={asset.id}
                className={`group relative overflow-hidden rounded-xl border bg-white transition-colors ${
                  isSelected ? "border-primary-600 ring-2 ring-primary-600" : "border-gray-100 hover:border-primary-200"
                }`}
              >
                <div className="relative aspect-square w-full bg-gray-50">
                  <Image
                    src={asset.url}
                    alt={asset.name}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 50vw, 200px"
                    className="object-cover"
                  />
                  {/* Hover actions overlay */}
                  <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => setPreview(asset)}
                      aria-label="Preview"
                      className="flex size-9 items-center justify-center rounded-full bg-white/90 text-ink-700 hover:text-primary-600"
                    >
                      <Eye className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => copyUrl(asset)}
                      aria-label="Copy URL"
                      className="flex size-9 items-center justify-center rounded-full bg-white/90 text-ink-700 hover:text-primary-600"
                    >
                      {copiedId === asset.id ? (
                        <Check className="size-4 text-success-600" aria-hidden="true" />
                      ) : (
                        <Copy className="size-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOne(asset)}
                      aria-label="Delete"
                      className="flex size-9 items-center justify-center rounded-full bg-white/90 text-ink-700 hover:text-accent-500"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 p-2">
                  <p className="min-w-0 truncate text-xs font-medium text-ink-700" title={asset.name}>
                    {asset.name}
                  </p>
                  {!onSelect && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(asset.id)}
                      aria-label={`Select ${asset.name}`}
                      className="size-4 shrink-0 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                    />
                  )}
                </div>
                {onSelect && (
                  <button
                    type="button"
                    onClick={() => onSelect(asset)}
                    className="absolute inset-x-0 bottom-0 bg-primary-600 py-1.5 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    Select
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Preview modal */}
      {preview && (
        <Modal
          open
          onClose={() => setPreview(null)}
          size="md"
          title={preview.name}
          description={preview.folder}
          footer={
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs text-ink-400">{preview.url}</span>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => copyUrl(preview)}>
                  {copiedId === preview.id ? "Copied" : "Copy URL"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleDeleteOne(preview)}
                  className="text-accent-500"
                >
                  <X className="size-4" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </div>
          }
        >
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-gray-50">
            <Image src={preview.url} alt={preview.name} fill unoptimized sizes="100%" className="object-contain" />
          </div>
        </Modal>
      )}

      {/* Delete confirmation modal */}
      {deletePending && (
        <ConfirmDialog
          open={!!deletePending}
          title={deletePending.title}
          description={`This action cannot be undone.\n\nIf this image is being used on products, categories, banners or other content, those references may break.`}
          confirmLabel={deletePending.confirmLabel}
          cancelLabel="Cancel"
          danger
          loading={isDeleting}
          usageCount={deletePending.usageCount}
          onConfirm={confirmDelete}
          onCancel={() => !isDeleting && setDeletePending(null)}
        />
      )}
    </div>
  );
}
