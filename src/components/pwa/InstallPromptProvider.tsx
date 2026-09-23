"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";

/**
 * The sheet only ever renders after the install prompt is eligible AND the
 * auto-prompt delay has elapsed (or the user opened it), so its markup has no
 * business in the first load. The provider itself stays eager — it has to be
 * mounted to capture `beforeinstallprompt` — but the UI is a separate chunk
 * fetched when the sheet actually opens.
 */
const InstallMobileSheet = dynamic(() => import("@/components/pwa/InstallMobileSheet"), {
  ssr: false,
});
import {
  INSTALL_AUTO_PROMPT_DELAY_MS,
  getDismissedAt,
  isDismissalActive,
  isIOSDevice,
  isIPadDevice,
  isMobileDevice,
  isStandaloneMode,
  setDismissedAt,
  shouldShowMobileSheet,
  type WindowLike,
} from "@/lib/pwa/installDetection";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallPromptContextValue {
  /** beforeinstallprompt captured and not yet used. */
  canInstallNative: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  /** Show the desktop header action (see shouldShowDesktopInstallButton). */
  showDesktopButton: boolean;
  sheetOpen: boolean;
  openSheet: () => void;
  /** Close the sheet; persist the dismissal cooldown when `persist` is true. */
  closeSheet: (persist: boolean) => void;
  /** Invoke the browser's native prompt. Returns false when unavailable. */
  promptInstall: () => Promise<boolean>;
}

const InstallPromptContext = createContext<InstallPromptContextValue | null>(null);

/**
 * Captures `beforeinstallprompt` (Android/Chromium), tracks installed/mobile/
 * iOS state client-side after mount (SSR renders nothing device-specific),
 * drives the mobile bottom sheet with its dismissal cooldown, and exposes
 * the native prompt to the desktop header action.
 *
 * The event is cleared after use per the standard lifecycle, and an
 * `appinstalled` event permanently hides all install UI afterwards.
 */
export function InstallPromptProvider({ children }: { children: ReactNode }) {
  const bipEventRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [canInstallNative, setCanInstallNative] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true); // fail-closed until known
  const [isMobile, setIsMobile] = useState(false);
  const [isIPad, setIsIPad] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const win = window as Window & WindowLike;
    const refreshDetection = () => {
      setIsStandalone(isStandaloneMode(win));
      setIsMobile(isMobileDevice(win));
      setIsIPad(isIPadDevice(win));
      setIsIOS(isIOSDevice(win));
    };
    refreshDetection();

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      bipEventRef.current = event as BeforeInstallPromptEvent;
      setCanInstallNative(true);
    };
    const onAppInstalled = () => {
      bipEventRef.current = null;
      setCanInstallNative(false);
      setSheetOpen(false);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  // Auto-open the mobile sheet once eligible, after a short grace period.
  useEffect(() => {
    if (sheetOpen) return;
    const win = window as Window & WindowLike;
    const eligible = shouldShowMobileSheet({
      isStandalone,
      isMobile,
      isIPad,
      canInstallNative,
      isIOS,
      dismissalActive: isDismissalActive(getDismissedAt(win), Date.now()),
      pathname: window.location.pathname,
    });
    if (!eligible) return;
    const timer = window.setTimeout(() => setSheetOpen(true), INSTALL_AUTO_PROMPT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [isStandalone, isMobile, isIPad, canInstallNative, isIOS, sheetOpen]);

  const promptInstall = useCallback(async () => {
    const event = bipEventRef.current;
    if (!event) return false;
    try {
      await event.prompt();
    } catch {
      // Browser already handled it or heuristics changed — treat as consumed.
    } finally {
      // Standard lifecycle: the event is single-use.
      bipEventRef.current = null;
      setCanInstallNative(false);
    }
    return true;
  }, []);

  const closeSheet = useCallback((persist: boolean) => {
    setSheetOpen(false);
    if (persist) setDismissedAt(window as Window & WindowLike, Date.now());
  }, []);

  const openSheet = useCallback(() => setSheetOpen(true), []);

  const value = useMemo<InstallPromptContextValue>(
    () => ({
      canInstallNative,
      isStandalone,
      isIOS,
      showDesktopButton:
        !isStandalone && !isMobile && !isIOS && canInstallNative,
      sheetOpen,
      openSheet,
      closeSheet,
      promptInstall,
    }),
    [canInstallNative, isStandalone, isIOS, isMobile, sheetOpen, openSheet, closeSheet, promptInstall],
  );

  return (
    <InstallPromptContext.Provider value={value}>
      {children}
      {sheetOpen && <InstallMobileSheet />}
    </InstallPromptContext.Provider>
  );
}

export function useInstallPrompt(): InstallPromptContextValue | null {
  return useContext(InstallPromptContext);
}
