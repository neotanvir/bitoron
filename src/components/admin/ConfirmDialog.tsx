"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import Button from "@/components/ui/Button";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  /** Future-ready: optional count of places where this asset is currently referenced. */
  usageCount?: number;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Reusable confirmation modal for destructive/irreversible actions. Supports
 * ESC-to-close, backdrop click, loading states, danger styling, and optional
 * usage tracking warnings.
 */
export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  loading = false,
  usageCount,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) onCancel();
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open, onCancel, loading]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/40 transition-opacity"
        onClick={() => !loading && onCancel()}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 w-full max-w-md rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl"
      >
        <h2 className="text-base font-bold text-ink-900">{title}</h2>
        {description && <p className="mt-2 text-sm text-ink-500 whitespace-pre-line">{description}</p>}
        {typeof usageCount === "number" && usageCount > 0 && (
          <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-800 border border-amber-200">
            Image is currently used in {usageCount} place{usageCount === 1 ? "" : "s"}.
          </div>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={danger ? "dark" : "primary"}
            disabled={loading}
            onClick={onConfirm}
            className={danger ? "bg-accent-500 text-white hover:bg-accent-600" : ""}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Deleting…
              </span>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
