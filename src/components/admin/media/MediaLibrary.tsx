"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Check,
  ChevronRight,
  Copy,
  Eye,
  Folder as FolderIcon,
  FolderPlus,
  Home,
  Loader2,
  Pencil,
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
import { uploadMediaFileAction } from "@/app/actions/admin/mediaActions";

interface MediaFolder {
  name: string;
  parentName: string | null;
}

const FOLDERS_STORAGE_KEY = "bitoron.admin.mediaFolders.v1";

function loadFolders(): MediaFolder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(FOLDERS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as MediaFolder[]) : [];
  } catch {
    return [];
  }
}

function saveFolders(folders: MediaFolder[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
  } catch {
    // Best-effort — ignore quota errors.
  }
}

interface MediaLibraryProps {
  /**
   * Called when an asset is picked. When provided (and `multiple` isn't),
   * the library renders a "Select" affordance per asset that picks
   * immediately (for use inside product/category editors). Omit for the
   * standalone media-page mode (manage-only).
   */
  onSelect?: (asset: MediaAsset) => void;
  /**
   * Called with every checked asset when the caller confirms a multi-select
   * (see `multiple`). Receives them in selection order.
   */
  onSelectMultiple?: (assets: MediaAsset[]) => void;
  /**
   * Switches picker mode to checkbox multi-select with a confirm button
   * ("Add Selected Images (N)") instead of selecting on first click.
   * Requires `onSelectMultiple`.
   */
  multiple?: boolean;
  /** Locks browsing to a single top-level folder (album) — no navigation UI. Used by the product-image picker. */
  folder?: string;
}

/**
 * Reusable Admin Media Library: folder tree (create/rename/open/move),
 * responsive grid gallery, search, upload (real files, persisted via
 * `uploadMediaFileAction` — not a browser-only object URL), preview modal,
 * copy-image-URL, single + multi-select, and bulk delete.
 *
 * Folder membership is stored on each asset as a flat name (`MediaAsset.folder`,
 * the pre-existing field) — folders themselves (including empty ones, and the
 * parent/child relationships between them) are tracked separately in
 * `localStorage` since the asset field alone can't represent an empty folder.
 * Renaming a folder updates every asset tagged with the old name, so existing
 * media references never break.
 */
export default function MediaLibrary({ onSelect, onSelectMultiple, multiple, folder }: MediaLibraryProps) {
  const media = useMedia();
  const service = useAdminService();
  const notify = useAdminToast();

  const [search, setSearch] = useState("");
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [path, setPath] = useState<string[]>(folder ? [folder] : []);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [movingAsset, setMovingAsset] = useState<MediaAsset | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<MediaAsset | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletePending, setDeletePending] = useState<{
    ids: string[];
    title: string;
    confirmLabel: string;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFolders(loadFolders());
  }, []);

  function persistFolders(next: MediaFolder[]) {
    setFolders(next);
    saveFolders(next);
  }

  const currentFolderName = path[path.length - 1] ?? null;

  // Legacy assets were tagged with a plain folder string before explicit
  // Folder records existed — surface those as top-level folders too, so
  // nothing already uploaded becomes invisible.
  const legacyTopLevelNames = useMemo(() => {
    const explicit = new Set(folders.map((f) => f.name));
    return Array.from(new Set(media.map((a) => a.folder))).filter((name) => name && !explicit.has(name));
  }, [media, folders]);

  const childFolders = useMemo(() => {
    const explicitChildren = folders
      .filter((f) => f.parentName === currentFolderName)
      .map((f) => f.name);
    const legacyChildren = currentFolderName === null ? legacyTopLevelNames : [];
    return Array.from(new Set([...explicitChildren, ...legacyChildren])).sort();
  }, [folders, currentFolderName, legacyTopLevelNames]);

  // At the root, show only files not filed into any folder — everything
  // else lives inside its folder, one level down, like a normal file
  // browser (open the folder tile to see what's in it).
  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return media
      .filter((asset) => (currentFolderName === null ? !asset.folder : asset.folder === currentFolderName))
      .filter((asset) => (query ? asset.name.toLowerCase().includes(query) : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [media, search, currentFolderName]);

  function openFolder(name: string) {
    setPath((prev) => [...prev, name]);
    setSelected(new Set());
  }

  function goToBreadcrumb(index: number) {
    // index -1 = root
    setPath((prev) => prev.slice(0, index + 1));
    setSelected(new Set());
  }

  function createFolder() {
    const name = newFolderName.trim();
    if (!name) return;
    if (folders.some((f) => f.name === name) || legacyTopLevelNames.includes(name)) {
      notify("A folder with this name already exists.", "info");
      return;
    }
    persistFolders([...folders, { name, parentName: currentFolderName }]);
    setNewFolderName("");
    setNewFolderOpen(false);
    notify(`Folder “${name}” created.`, "success");
  }

  function startRename(name: string) {
    setRenaming(name);
    setRenameValue(name);
  }

  function confirmRename() {
    if (!renaming) return;
    const nextName = renameValue.trim();
    if (!nextName || nextName === renaming) {
      setRenaming(null);
      return;
    }
    if (folders.some((f) => f.name === nextName) || legacyTopLevelNames.includes(nextName)) {
      notify("A folder with this name already exists.", "info");
      return;
    }

    // Rename the folder record (or create one for a legacy folder that never
    // had an explicit record), cascade to any child folders' parentName, and
    // relabel every asset currently tagged with the old name so existing
    // image references keep resolving under the new folder.
    const hadRecord = folders.some((f) => f.name === renaming);
    const nextFolders = hadRecord
      ? folders.map((f) =>
          f.name === renaming
            ? { ...f, name: nextName }
            : f.parentName === renaming
              ? { ...f, parentName: nextName }
              : f,
        )
      : [
          ...folders.map((f) => (f.parentName === renaming ? { ...f, parentName: nextName } : f)),
          { name: nextName, parentName: currentFolderName === renaming ? currentFolderName : null },
        ];
    persistFolders(nextFolders);

    for (const asset of media) {
      if (asset.folder === renaming) {
        service.media.update(asset.id, { folder: nextName });
      }
    }

    setPath((prev) => prev.map((p) => (p === renaming ? nextName : p)));
    setRenaming(null);
    notify(`Renamed to “${nextName}”.`, "success");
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

  /** Uploads real files via the same server action product image upload uses — not a browser-only object URL. */
  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    let failures = 0;
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadMediaFileAction(formData);
      if (result.success) {
        service.media.create({
          url: result.url,
          name: result.name,
          mimeType: file.type || "image/*",
          size: file.size,
          folder: currentFolderName ?? "Uploads",
          mediaAssetId: result.mediaAssetId,
        });
      } else {
        failures += 1;
      }
    }
    setUploading(false);
    if (failures > 0) notify(`${failures} file(s) failed to upload.`, "info");
  }

  function moveAsset(asset: MediaAsset, targetFolder: string) {
    service.media.update(asset.id, { folder: targetFolder });
    setMovingAsset(null);
    notify(`Moved “${asset.name}” to “${targetFolder}”.`, "success");
  }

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

  const allFolderNames = useMemo(
    () => Array.from(new Set([...folders.map((f) => f.name), ...legacyTopLevelNames])).sort(),
    [folders, legacyTopLevelNames],
  );

  const lockedToFolder = Boolean(folder);
  const pickerMode = Boolean(onSelect || onSelectMultiple);
  const multiSelectMode = pickerMode && Boolean(multiple && onSelectMultiple);

  function confirmMultiSelect() {
    if (!onSelectMultiple) return;
    const chosen = Array.from(selected)
      .map((id) => media.find((asset) => asset.id === id))
      .filter((asset): asset is MediaAsset => Boolean(asset));
    if (chosen.length === 0) return;
    onSelectMultiple(chosen);
    clearSelection();
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Breadcrumb + folder actions (hidden when locked to a single picker folder) */}
      {!lockedToFolder && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-sm">
            <button
              type="button"
              onClick={() => goToBreadcrumb(-1)}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium transition-colors ${
                currentFolderName === null ? "text-ink-900" : "text-ink-500 hover:bg-gray-50 hover:text-ink-900"
              }`}
            >
              <Home className="size-3.5" aria-hidden="true" />
              Media
            </button>
            {path.map((segment, index) => (
              <span key={segment} className="flex items-center gap-1">
                <ChevronRight className="size-3.5 text-ink-300" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => goToBreadcrumb(index)}
                  className={`rounded-lg px-2 py-1 font-medium transition-colors ${
                    index === path.length - 1 ? "text-ink-900" : "text-ink-500 hover:bg-gray-50 hover:text-ink-900"
                  }`}
                >
                  {segment}
                </button>
              </span>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setNewFolderOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-gray-50 active:scale-[0.98]"
          >
            <FolderPlus className="size-3.5" aria-hidden="true" />
            New Folder
          </button>
        </div>
      )}

      {newFolderOpen && (
        <div className="flex items-center gap-2 rounded-xl border border-primary-100 bg-primary-50/40 p-3">
          <FolderIcon className="size-4 shrink-0 text-primary-600" aria-hidden="true" />
          <input
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") createFolder();
              if (e.key === "Escape") setNewFolderOpen(false);
            }}
            placeholder="Folder name"
            className="h-9 flex-1 rounded-lg border border-gray-200 bg-white px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          />
          <Button onClick={createFolder}>Create</Button>
          <Button variant="secondary" onClick={() => { setNewFolderOpen(false); setNewFolderName(""); }}>
            Cancel
          </Button>
        </div>
      )}

      {/* Search */}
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

      {/* Upload area */}
      <label
        htmlFor="media-upload"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFiles(event.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/60 px-4 py-6 text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40 ${
          uploading ? "cursor-wait opacity-70" : "cursor-pointer"
        }`}
      >
        {uploading ? (
          <Loader2 className="size-5 animate-spin text-primary-600" aria-hidden="true" />
        ) : (
          <Upload className="size-5 text-primary-600" aria-hidden="true" />
        )}
        <p className="text-sm font-semibold text-ink-800">
          {uploading
            ? "Uploading…"
            : `Drag & drop images here, or click to upload${currentFolderName ? ` to "${currentFolderName}"` : ""}`}
        </p>
        <p className="text-xs text-ink-400">PNG, JPG, WEBP, SVG</p>
        <input
          ref={fileInputRef}
          id="media-upload"
          type="file"
          accept="image/*"
          multiple
          disabled={uploading}
          className="sr-only"
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </label>

      {/* Bulk delete (standalone manage mode only) */}
      {!pickerMode && selected.size > 0 && (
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

      {/* Multi-select confirm bar (picker mode with `multiple`) */}
      {multiSelectMode && selected.size > 0 && (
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
              onClick={confirmMultiSelect}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
            >
              <Check className="size-3.5" aria-hidden="true" />
              Add Selected Images ({selected.size})
            </button>
          </div>
        </div>
      )}

      {/* Folder tiles */}
      {childFolders.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {childFolders.map((name) => (
            <li key={name} className="group relative">
              {renaming === name ? (
                <div className="flex items-center gap-1 rounded-xl border border-primary-300 bg-white p-3">
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") confirmRename();
                      if (e.key === "Escape") setRenaming(null);
                    }}
                    className="h-8 min-w-0 flex-1 rounded border border-gray-200 px-2 text-xs"
                  />
                  <button type="button" onClick={confirmRename} aria-label="Confirm rename" className="shrink-0 text-primary-600">
                    <Check className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openFolder(name)}
                  className="flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-gray-100 bg-white p-4 transition-all duration-150 ease-out hover:border-primary-200 hover:shadow-sm active:scale-[0.98]"
                >
                  <FolderIcon className="size-8 text-primary-500" aria-hidden="true" />
                  <span className="w-full truncate text-xs font-semibold text-ink-800">{name}</span>
                </button>
              )}
              {renaming !== name && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startRename(name);
                  }}
                  aria-label={`Rename ${name}`}
                  className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-white/90 text-ink-400 opacity-0 shadow-sm transition-opacity hover:text-primary-600 group-hover:opacity-100"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Grid gallery */}
      {rows.length === 0 && childFolders.length === 0 ? (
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
                    {!lockedToFolder && allFolderNames.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMovingAsset(asset)}
                        aria-label="Move to folder"
                        className="flex size-9 items-center justify-center rounded-full bg-white/90 text-ink-700 hover:text-primary-600"
                      >
                        <FolderIcon className="size-4" aria-hidden="true" />
                      </button>
                    )}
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
                  {(!pickerMode || multiSelectMode) && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(asset.id)}
                      aria-label={`Select ${asset.name}`}
                      className="size-4 shrink-0 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                    />
                  )}
                </div>
                {onSelect && !multiSelectMode && (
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

      {/* Move-to-folder modal */}
      {movingAsset && (
        <Modal open onClose={() => setMovingAsset(null)} title={`Move “${movingAsset.name}”`}>
          <ul className="flex flex-col gap-1">
            {allFolderNames.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => moveAsset(movingAsset, name)}
                  disabled={name === movingAsset.folder}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-ink-800 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-ink-300 disabled:hover:bg-transparent"
                >
                  <FolderIcon className="size-4 text-primary-500" aria-hidden="true" />
                  {name}
                  {name === movingAsset.folder && <span className="ml-auto text-xs text-ink-400">Current</span>}
                </button>
              </li>
            ))}
          </ul>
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
          onConfirm={confirmDelete}
          onCancel={() => !isDeleting && setDeletePending(null)}
        />
      )}
    </div>
  );
}
