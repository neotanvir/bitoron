"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface MobileFilterDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  ariaLabel?: string;
  children: ReactNode;
}

/**
 * Renders its children as a static sidebar on desktop and a slide-over
 * drawer (with backdrop, close button, and Escape-to-close) on mobile,
 * controlled by `open`.
 */
export default function MobileFilterDrawer({
  open,
  onClose,
  title = "Filters",
  ariaLabel = "Product filters",
  children,
}: MobileFilterDrawerProps) {
  useEffect(() => {
    if (!open) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open, onClose]);

  return (
    <div
      className={`fixed inset-0 z-40 lg:static lg:z-auto ${open ? "" : "hidden lg:block"}`}
    >
      {open && (
        <div
          className="fixed inset-0 bg-black/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <div
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={ariaLabel}
        className="relative z-10 h-full w-[85%] max-w-xs overflow-y-auto bg-white p-4 shadow-2xl lg:static lg:h-auto lg:w-full lg:max-w-none lg:overflow-visible lg:bg-transparent lg:p-0 lg:shadow-none"
      >
        {open && (
          <div className="mb-3 flex items-center justify-between lg:hidden">
            <h2 className="text-base font-bold text-ink-900">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title.toLowerCase()}`}
              className="flex size-9 items-center justify-center rounded-full text-ink-500 hover:bg-gray-50"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
