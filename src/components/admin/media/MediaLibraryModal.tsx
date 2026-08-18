"use client";

import Modal from "@/components/admin/Modal";
import MediaLibrary from "@/components/admin/media/MediaLibrary";
import type { MediaAsset } from "@/lib/admin/store";

interface MediaLibraryModalProps {
  open: boolean;
  onClose: () => void;
  /** Required unless `multiple` + `onSelectMultiple` are used instead. */
  onSelect?: (asset: MediaAsset) => void;
  /** Called with every checked asset when the admin confirms a multi-select. Requires `multiple`. */
  onSelectMultiple?: (assets: MediaAsset[]) => void;
  /** Switches to checkbox multi-select with an "Add Selected Images" confirm button. */
  multiple?: boolean;
  folder?: string;
  /** Locks browsing to a registered MediaFolder (Stage 3F) — takes precedence over `folder`. */
  folderId?: string;
  title?: string;
}

/**
 * Modal wrapper around `MediaLibrary` for selecting media assets inside forms
 * (ProductForm, CategoriesManager, BrandsManager, Homepage CMS). Pass
 * `multiple` + `onSelectMultiple` for a picker that lets the admin check
 * several images and confirm them in one action.
 */
export default function MediaLibraryModal({
  open,
  onClose,
  onSelect,
  onSelectMultiple,
  multiple,
  folder,
  folderId,
  title = "Select Media Asset",
}: MediaLibraryModalProps) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={title}
      description={
        multiple
          ? "Choose one or more assets, or upload new images, then confirm."
          : "Choose an existing asset from the library or upload a new image."
      }
    >
      <div className="max-h-[75vh] overflow-y-auto pr-1">
        <MediaLibrary
          folder={folder}
          folderId={folderId}
          multiple={multiple}
          onSelect={
            onSelect
              ? (asset) => {
                  onSelect(asset);
                  onClose();
                }
              : undefined
          }
          onSelectMultiple={
            onSelectMultiple
              ? (assets) => {
                  onSelectMultiple(assets);
                  onClose();
                }
              : undefined
          }
        />
      </div>
    </Modal>
  );
}
