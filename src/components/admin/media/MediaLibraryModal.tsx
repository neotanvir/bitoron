"use client";

import Modal from "@/components/admin/Modal";
import MediaLibrary from "@/components/admin/media/MediaLibrary";
import type { MediaAsset } from "@/lib/admin/store";

interface MediaLibraryModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (asset: MediaAsset) => void;
  folder?: string;
  title?: string;
}

/**
 * Modal wrapper around `MediaLibrary` for selecting media assets inside forms
 * (ProductForm, CategoriesManager, BrandsManager, Homepage CMS).
 */
export default function MediaLibraryModal({
  open,
  onClose,
  onSelect,
  folder,
  title = "Select Media Asset",
}: MediaLibraryModalProps) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={title}
      description="Choose an existing asset from the library or upload a new image."
    >
      <div className="max-h-[75vh] overflow-y-auto pr-1">
        <MediaLibrary
          folder={folder}
          onSelect={(asset) => {
            onSelect(asset);
            onClose();
          }}
        />
      </div>
    </Modal>
  );
}
