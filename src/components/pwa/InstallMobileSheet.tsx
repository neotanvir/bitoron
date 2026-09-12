"use client";

import { useEffect, useRef } from "react";
import { Share, X } from "lucide-react";
import { useInstallPrompt } from "@/components/pwa/InstallPromptProvider";

/**
 * Mobile install bottom sheet. Two variants:
 *  - Android/Chromium: "Install App" invokes the browser's own native prompt.
 *  - iOS: instructional copy for Share → Add to Home Screen — it NEVER claims
 *    a native prompt is available (iOS does not offer one).
 *
 * Non-blocking by design: a dismissible card docked to the bottom, Escape
 * closes it, no full-screen overlay, and it cannot appear on commerce or
 * account routes (see installDetection suppression rules).
 */
export default function InstallMobileSheet() {
  const ctx = useInstallPrompt();
  const installButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!ctx?.sheetOpen) return;
    installButtonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") ctx.closeSheet(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctx?.sheetOpen, ctx]);

  if (!ctx?.sheetOpen) return null;

  const isIOSInstructional = ctx.isIOS && !ctx.canInstallNative;

  const handleInstall = async () => {
    if (isIOSInstructional) {
      // Nothing to invoke on iOS — the instructions ARE the action.
      ctx.closeSheet(true);
      return;
    }
    await ctx.promptInstall();
    ctx.closeSheet(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="bitoron-install-title"
      aria-describedby="bitoron-install-description"
      className="fixed inset-x-0 bottom-0 z-40 px-4 pb-4 sm:px-6"
    >
      <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-2xl">
        {/* Actual brand logo (static PWA icon, never a runtime admin fetch). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-xl" />

        <div className="min-w-0 flex-1">
          <p id="bitoron-install-title" className="text-sm font-bold text-ink-900">
            {isIOSInstructional ? "Add Bitoron to your Home Screen" : "Install Bitoron App"}
          </p>
          <p id="bitoron-install-description" className="mt-0.5 text-xs leading-snug text-ink-500">
            {isIOSInstructional ? "Tap Share, then “Add to Home Screen”." : "Get faster access to Bitoron from your home screen."}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            ref={installButtonRef}
            type="button"
            onClick={handleInstall}
            className="flex items-center gap-1.5 rounded-full bg-primary-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            {isIOSInstructional ? <Share className="size-3.5" aria-hidden="true" /> : null}
            {isIOSInstructional ? "How to add" : "Install App"}
          </button>
          <button
            type="button"
            onClick={() => ctx.closeSheet(true)}
            className="rounded-lg px-2 py-2 text-xs font-medium text-ink-500 transition-colors hover:bg-gray-50 hover:text-ink-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={() => ctx.closeSheet(true)}
            aria-label="Dismiss install suggestion"
            className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-gray-50 hover:text-ink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
