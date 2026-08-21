"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  Package,
  Search,
  Trash2,
  Upload,
  RefreshCw,
} from "lucide-react";
import Modal from "@/components/admin/Modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import Button from "@/components/ui/Button";
import { useAdminToast } from "@/lib/admin/store";
import type { MediaAsset } from "@/lib/admin/store";
import {
  getAdminMediaAssetsAction,
  deleteAdminMediaAssetAction,
  uploadMediaFileAction,
  uploadProductImageAction,
  type MediaFolderTreeItem,
} from "@/app/actions/admin/mediaActions";

interface MediaLibraryProps {
  /** Called when an asset is picked in single-select mode. */
  onSelect?: (asset: MediaAsset) => void;
  /** Called with every checked asset when admin confirms a multi-select. */
  onSelectMultiple?: (assets: MediaAsset[]) => void;
  /** Switches picker mode to checkbox multi-select. */
  multiple?: boolean;
  /** Locks browsing to a single folder filter (e.g., "bitoron/products/id"). */
  folder?: string;
  /** Locks browsing to a registered MediaFolder (Stage 3F) — takes precedence over `folder`. */
  folderId?: string;
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Server-Backed Admin Media Library (Stage 3D).
 * Connected directly to PostgreSQL DB via `getAdminMediaAssetsAction`.
 * Supports dynamic folder navigation, product ownership tracking, live search,
 * copy public URL, single/multi-select, and safe deletion protection.
 */
export default function MediaLibrary({ onSelect, onSelectMultiple, multiple, folder: fixedFolder, folderId: fixedFolderId }: MediaLibraryProps) {
  const notify = useAdminToast();

  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [folders, setFolders] = useState<MediaFolderTreeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  // Selection key: "" = all, "all-products" pseudo, MediaFolder.id, or `raw:{path}`.
  const [folderSelection, setFolderSelection] = useState<string>(fixedFolderId || fixedFolder || "");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletePending, setDeletePending] = useState<MediaAsset | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Derive the request filter + display path from the selection key.
  // Product folders filter by the ProductImage → Product relationship
  // (`productId`); raw folders keep filtering by path / registered id.
  const selectedEntry = folders.find((f) => f.id === folderSelection);
  const requestFilter: { folder?: string; folderId?: string; productId?: string } =
    folderSelection === "all-products"
      ? { folder: "bitoron/products/*" }
      : folderSelection === ""
        ? {}
        : folderSelection.startsWith("raw:")
          ? { folder: folderSelection.slice(4) }
          : folderSelection.startsWith("product:")
            ? { productId: folderSelection.slice("product:".length) }
            : selectedEntry?.productId
              ? { productId: selectedEntry.productId }
              : selectedEntry
                ? { folderId: selectedEntry.id }
                : // Selection made before the folder tree loaded (e.g. the
                  // modal's raw-path lock) — pass the path through as a filter.
                  { folder: fixedFolder || undefined };
  // Raw path for the upload-to-folder heuristic and toasts.
  const activeFolder = folderSelection === "all-products" ? "" : selectedEntry?.folder ?? (folderSelection.startsWith("raw:") ? folderSelection.slice(4) : fixedFolder || "");
  const productFolderOptions = folders.filter((f) => f.kind === "PRODUCT");
  const otherFolderOptions = folders.filter((f) => f.kind !== "PRODUCT");

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getAdminMediaAssetsAction({
        folder: fixedFolderId ? undefined : requestFilter.folder,
        folderId: fixedFolderId ?? requestFilter.folderId,
        productId: fixedFolderId ? undefined : requestFilter.productId,
        search: search || undefined,
        limit: 300,
      });

      if (res.success) {
        const formatted: MediaAsset[] = res.assets.map((a) => ({
          id: a.id,
          url: a.url,
          name: a.providerId.split("/").pop() || a.providerId,
          mimeType: a.mimeType || "image",
          size: a.bytes || 0,
          folder: a.folder || "bitoron/media",
          createdAt: a.createdAt,
          mediaAssetId: a.id,
          width: a.width,
          height: a.height,
          attachedProducts: a.attachedProducts,
        }));

        setAssets(formatted);
        if (res.folders) setFolders(res.folders);
      } else {
        notify(res.error || "Failed to load media assets.", "info");
      }
    } catch {
      notify("Failed to connect to media service.", "info");
    } finally {
      setLoading(false);
    }
  }, [requestFilter.folder, requestFilter.folderId, requestFilter.productId, fixedFolderId, search, notify]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);

    let successCount = 0;
    // Product folders upload through the product action (correct folder
    // registration); raw product-ish folders keep the path-derived routing,
    // and everything else goes to the generic upload folder.
    const selectedProductId =
      selectedEntry?.productId ??
      (folderSelection.startsWith("product:") ? folderSelection.slice("product:".length) : undefined);
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append("file", file);

      const res = selectedProductId
        ? await uploadProductImageAction(formData, selectedProductId)
        : activeFolder.startsWith("bitoron/products/")
          ? await uploadProductImageAction(formData, activeFolder.replace("bitoron/products/", ""))
          : await uploadMediaFileAction(formData);

      if (res.success) successCount++;
      else notify(`Upload failed: ${res.error}`, "info");
    }

    if (successCount > 0) {
      notify(`Uploaded ${successCount} file(s) to ${activeFolder || "library"}.`, "success");
      await fetchAssets();
    }
    setUploading(false);
  }

  function copyUrl(url: string) {
    navigator.clipboard.writeText(url);
    notify("Public URL copied to clipboard.", "success");
  }

  function toggleSelect(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  }

  function handleConfirmMultiSelect() {
    if (!onSelectMultiple) return;
    const selectedAssets = assets.filter((a) => selectedIds.has(a.id));
    onSelectMultiple(selectedAssets);
  }

  async function handleDeleteAsset() {
    if (!deletePending) return;
    setIsDeleting(true);

    const res = await deleteAdminMediaAssetAction(deletePending.id);
    if (res.success) {
      notify("Media asset deleted successfully.", "success");
      if (previewAsset?.id === deletePending.id) setPreviewAsset(null);
      await fetchAssets();
    } else {
      notify(res.error || "Failed to delete media asset.", "info");
    }

    setIsDeleting(false);
    setDeletePending(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-1 items-center gap-3">
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search filename, product, or folder…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-xs font-medium text-ink-800 placeholder-ink-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>

          {!fixedFolder && (
            <select
              value={folderSelection}
              onChange={(e) => setFolderSelection(e.target.value)}
              className="rounded-xl border border-gray-200 py-2 pl-3 pr-8 text-xs font-semibold text-ink-700 bg-white focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 max-w-[16rem]"
            >
              <option value="">All Folders (All Media)</option>
              <option value="all-products">📁 All Products</option>
              {productFolderOptions.length > 0 && (
                <optgroup label="Products">
                  {productFolderOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      📁 {f.label} ({f.assetCount})
                    </option>
                  ))}
                </optgroup>
              )}
              {otherFolderOptions.length > 0 && (
                <optgroup label="Other Folders">
                  {otherFolderOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      📁 {f.label} ({f.assetCount})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}

          <button
            type="button"
            onClick={() => fetchAssets()}
            title="Refresh assets"
            className="rounded-xl border border-gray-200 p-2 text-ink-600 hover:bg-gray-50 hover:text-primary-600"
          >
            <RefreshCw className={`size-4 ${loading ? "animate-spin text-primary-600" : ""}`} aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {multiple && selectedIds.size > 0 && (
            <Button onClick={handleConfirmMultiSelect}>
              Add Selected ({selectedIds.size})
            </Button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary-700 disabled:opacity-70"
          >
            {uploading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-4" aria-hidden="true" />
            )}
            Upload Image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              handleFileUpload(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {/* Main Grid */}
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        {loading ? (
          <div className="flex min-h-[300px] flex-col items-center justify-center gap-2 text-ink-400">
            <Loader2 className="size-8 animate-spin text-primary-600" aria-hidden="true" />
            <p className="text-xs font-medium">Loading server media assets…</p>
          </div>
        ) : assets.length === 0 ? (
          <div className="flex min-h-[250px] flex-col items-center justify-center gap-2 text-center text-ink-400">
            <ImageIcon className="size-10 text-gray-300" aria-hidden="true" />
            <p className="text-sm font-semibold text-ink-700">No media assets found</p>
            <p className="text-xs">
              {search ? `No images matching "${search}"` : "Upload images to populate the media library."}
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {assets.map((asset) => {
              const isSelected = selectedIds.has(asset.id);
              const hasAttached = (asset.attachedProducts?.length ?? 0) > 0;

              return (
                <li
                  key={asset.id}
                  className={`group relative aspect-square overflow-hidden rounded-xl border bg-gray-50 transition-all ${
                    isSelected ? "border-primary-500 ring-2 ring-primary-500" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={asset.url} alt={asset.name} className="size-full object-cover" />

                  {/* Multi-select checkbox */}
                  {multiple && (
                    <button
                      type="button"
                      onClick={() => toggleSelect(asset.id)}
                      className={`absolute left-2 top-2 flex size-6 items-center justify-center rounded-lg shadow-sm transition-all ${
                        isSelected ? "bg-primary-600 text-white" : "bg-black/40 text-white opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                    </button>
                  )}

                  {/* Product Usage Badge */}
                  {hasAttached && (
                    <span
                      title={`Attached to ${asset.attachedProducts![0].name}`}
                      className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm"
                    >
                      <Package className="size-3 text-primary-400" aria-hidden="true" />
                      In Use
                    </span>
                  )}

                  {/* Action Overlay */}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/70 p-2 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => setPreviewAsset(asset)}
                      title="View details"
                      className="rounded p-1 text-white hover:bg-white/20"
                    >
                      <Eye className="size-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => copyUrl(asset.url)}
                      title="Copy Public URL"
                      className="rounded p-1 text-white hover:bg-white/20"
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                    </button>

                    {onSelect && !multiple && (
                      <button
                        type="button"
                        onClick={() => onSelect(asset)}
                        className="rounded bg-primary-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-primary-700"
                      >
                        Select
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Asset Preview Modal */}
      {previewAsset && (
        <Modal
          open={Boolean(previewAsset)}
          onClose={() => setPreviewAsset(null)}
          size="lg"
          title="Media Asset Details"
        >
          <div className="flex flex-col gap-5 sm:flex-row">
            <div className="relative aspect-square max-h-[300px] w-full overflow-hidden rounded-xl border border-gray-100 bg-gray-50 sm:w-1/2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewAsset.url} alt={previewAsset.name} className="size-full object-contain" />
            </div>

            <div className="flex flex-1 flex-col gap-3 text-xs text-ink-700">
              <div>
                <span className="font-semibold text-ink-900">Filename:</span>
                <p className="font-mono text-ink-600 break-all">{previewAsset.name}</p>
              </div>

              <div>
                <span className="font-semibold text-ink-900">Cloudinary Folder:</span>
                <p className="font-mono text-primary-600">{previewAsset.folder}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="font-semibold text-ink-900">Dimensions:</span>
                  <p>{previewAsset.width && previewAsset.height ? `${previewAsset.width} × ${previewAsset.height} px` : "N/A"}</p>
                </div>
                <div>
                  <span className="font-semibold text-ink-900">Size:</span>
                  <p>{formatBytes(previewAsset.size)}</p>
                </div>
              </div>

              <div>
                <span className="font-semibold text-ink-900">Uploaded:</span>
                <p>{new Date(previewAsset.createdAt).toLocaleString()}</p>
              </div>

              {previewAsset.attachedProducts && previewAsset.attachedProducts.length > 0 && (
                <div className="rounded-xl bg-gray-50 p-3 border border-gray-100">
                  <span className="font-semibold text-ink-900 flex items-center gap-1.5 mb-1.5">
                    <Package className="size-3.5 text-primary-600" aria-hidden="true" />
                    Attached Products ({previewAsset.attachedProducts.length}):
                  </span>
                  <ul className="flex flex-col gap-1">
                    {previewAsset.attachedProducts.map((p) => (
                      <li key={p.id} className="flex items-center justify-between">
                        <span className="truncate text-ink-800 font-medium">{p.name}</span>
                        <Link
                          href={`/admin/products/${p.id}/edit`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 hover:underline"
                        >
                          Edit
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-auto flex items-center gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => copyUrl(previewAsset.url)}
                  className="flex-1"
                >
                  <Copy className="size-3.5 mr-1" aria-hidden="true" />
                  Copy URL
                </Button>

                {onSelect && !multiple && (
                  <Button
                    onClick={() => {
                      onSelect(previewAsset);
                      setPreviewAsset(null);
                    }}
                    className="flex-1"
                  >
                    Select Asset
                  </Button>
                )}

                <button
                  type="button"
                  onClick={() => setDeletePending(previewAsset)}
                  title="Delete asset"
                  className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deletePending)}
        onCancel={() => setDeletePending(null)}
        onConfirm={handleDeleteAsset}
        loading={isDeleting}
        title="Delete Media Asset"
        description={
          deletePending?.attachedProducts && deletePending.attachedProducts.length > 0
            ? `Warning: This asset is currently attached to ${deletePending.attachedProducts.length} product(s). Server protection will prevent deletion until references are removed.`
            : "Are you sure you want to delete this media asset from the database?"
        }
        confirmLabel="Delete Asset"
        danger
      />
    </div>
  );
}
