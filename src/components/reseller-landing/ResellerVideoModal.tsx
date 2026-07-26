"use client";

import Modal from "@/components/admin/Modal";

interface ResellerVideoModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ResellerVideoModal({ open, onClose }: ResellerVideoModalProps) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="How Bitoron Reselling Works"
      description="Watch this 2-minute overview to learn how you can start earning with zero investment."
    >
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-ink-900 shadow-inner">
        <iframe
          className="size-full"
          src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"
          title="How Bitoron Reselling Works"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    </Modal>
  );
}
