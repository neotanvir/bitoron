"use client";

import { Download } from "lucide-react";
import { useInstallPrompt } from "@/components/pwa/InstallPromptProvider";

/**
 * Desktop "Install App" header action. Rendered inside HeaderActions'
 * desktop cluster only (hidden on phones, where the bottom sheet handles
 * installation). Appears exclusively when the browser actually fired
 * beforeinstallprompt and the app is not already installed — clicking it
 * invokes the browser's own native installation prompt.
 */
export default function InstallAppHeaderButton() {
  const ctx = useInstallPrompt();
  if (!ctx?.showDesktopButton) return null;

  return (
    <button
      type="button"
      onClick={() => void ctx.promptInstall()}
      className="hidden items-center gap-1.5 rounded-full border border-primary-200 px-3 py-1.5 text-xs font-semibold text-primary-700 transition-colors hover:border-primary-400 hover:text-primary-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 md:flex"
    >
      <Download className="size-3.5" aria-hidden="true" />
      Install App
    </button>
  );
}
