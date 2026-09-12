/**
 * Pure PWA-install detection rules (PWA Install UX phase).
 *
 * Everything here is a plain function over a `WindowLike` so the exact
 * eligibility logic is unit-testable in Node without a browser, and so the
 * client components can apply it AFTER mount (keeping SSR output free of
 * device-dependent markup — no hydration mismatch).
 */

export const INSTALL_DISMISSAL_STORAGE_KEY = "bitoron.pwa.install.dismissedAt";

/** Once dismissed, the mobile sheet stays away for two weeks. */
export const INSTALL_DISMISSAL_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

/** Grace period before the mobile sheet may auto-appear. */
export const INSTALL_AUTO_PROMPT_DELAY_MS = 3000;

/**
 * Routes where an install popup would obstruct commerce or sensitive flows.
 * The sheet never auto-opens on these paths.
 */
export const INSTALL_SUPPRESSED_PATH_PREFIXES = [
  "/checkout",
  "/cart",
  "/admin",
  "/reseller",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/offline",
];

export interface WindowLike {
  navigator?: {
    userAgent?: string;
    standalone?: boolean;
    userAgentData?: { mobile?: boolean };
    maxTouchPoints?: number;
  };
  matchMedia?: (query: string) => { matches: boolean };
  localStorage?: Pick<Storage, "getItem" | "setItem">;
}

/** True when running as an installed app (any standalone-ish display mode). */
export function isStandaloneMode(win: WindowLike): boolean {
  const media = win.matchMedia?.(
    "(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen)",
  );
  if (media?.matches) return true;
  // iOS Safari never exposes display-mode for home-screen apps.
  return win.navigator?.standalone === true;
}

/** iOS/iPadOS detection, including iPadOS masquerading as desktop Safari. */
export function isIOSDevice(win: WindowLike): boolean {
  const ua = win.navigator?.userAgent ?? "";
  if (/iPhone|iPod/i.test(ua)) return true;
  if (/iPad/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && (win.navigator?.maxTouchPoints ?? 0) > 1) return true;
  return false;
}

/** iPad detection, including iPadOS's desktop-Safari masquerade. */
export function isIPadDevice(win: WindowLike): boolean {
  const ua = win.navigator?.userAgent ?? "";
  if (/iPad/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && (win.navigator?.maxTouchPoints ?? 0) > 1;
}

/** Mobile device detection — capability first, UA fallback; never width-only. */
export function isMobileDevice(win: WindowLike): boolean {
  const uaData = win.navigator?.userAgentData;
  if (typeof uaData?.mobile === "boolean") return uaData.mobile;
  // iPads are NOT phones: they never get the auto-popup phone sheet. Their
  // install affordance is the iPad-instructional sheet (see
  // shouldShowMobileSheet), not this flag.
  if (isIPadDevice(win)) return false;
  if (isIOSDevice(win)) return true; // iPhone / iPod touch
  return /Android/i.test(win.navigator?.userAgent ?? "");
}

export function getDismissedAt(win: WindowLike): number | null {
  try {
    const raw = win.localStorage?.getItem(INSTALL_DISMISSAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    // Private-browsing / unavailable storage: behave as never-dismissed.
    return null;
  }
}

export function setDismissedAt(win: WindowLike, now: number): void {
  try {
    win.localStorage?.setItem(INSTALL_DISMISSAL_STORAGE_KEY, String(now));
  } catch {
    // Private-browsing storage failures must never break the UI.
  }
}

export function isDismissalActive(
  dismissedAt: number | null,
  now: number,
  cooldownMs: number = INSTALL_DISMISSAL_COOLDOWN_MS,
): boolean {
  return dismissedAt !== null && now - dismissedAt < cooldownMs;
}

export function isInstallPromptSuppressedPath(pathname: string): boolean {
  return INSTALL_SUPPRESSED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/") || pathname.startsWith(prefix + "?"),
  );
}

export interface MobileSheetEligibility {
  isStandalone: boolean;
  isMobile: boolean;
  /** iPad / iPadOS (Safari) — receives only the instructional variant. */
  isIPad: boolean;
  /** A captured `beforeinstallprompt` event is available (Android/Chromium). */
  canInstallNative: boolean;
  isIOS: boolean;
  dismissalActive: boolean;
  pathname: string;
}

/**
 * The mobile bottom sheet may appear only when: not already installed, not
 * dismissed within the cooldown, not on a suppressed route, and EITHER
 *
 *   - a PHONE with a native install prompt (Android/Chromium), or
 *   - an iPhone/iPad on iOS, where the sheet becomes Share → Add to Home
 *     Screen instructions and never claims a native prompt exists.
 *
 * iPads are deliberately included only via the iOS instructional branch:
 * they are not phones, so Chromium-tablet beforeinstallprompt handling stays
 * with the desktop header action instead.
 */
export function shouldShowMobileSheet(eligibility: MobileSheetEligibility): boolean {
  if (eligibility.isStandalone) return false;
  if (eligibility.dismissalActive) return false;
  if (isInstallPromptSuppressedPath(eligibility.pathname)) return false;

  const iosInstructional = eligibility.isIOS && !eligibility.canInstallNative;
  if (eligibility.isIPad) return iosInstructional;
  if (!eligibility.isMobile) return false;
  return eligibility.canInstallNative || eligibility.isIOS;
}

/**
 * The desktop "Install App" header action appears only when the browser
 * actually offered beforeinstallprompt (Chromium desktop) and the app is not
 * installed. iOS never receives it; mobile phones are handled by the sheet.
 */
export function shouldShowDesktopInstallButton(eligibility: {
  isStandalone: boolean;
  isMobile: boolean;
  isIOS: boolean;
  canInstallNative: boolean;
}): boolean {
  return !eligibility.isStandalone && !eligibility.isMobile && !eligibility.isIOS && eligibility.canInstallNative;
}
