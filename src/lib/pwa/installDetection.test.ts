import assert from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  INSTALL_DISMISSAL_COOLDOWN_MS,
  getDismissedAt,
  isDismissalActive,
  isIOSDevice,
  isIPadDevice,
  isMobileDevice,
  isStandaloneMode,
  setDismissedAt,
  shouldShowDesktopInstallButton,
  shouldShowMobileSheet,
  isInstallPromptSuppressedPath,
  type WindowLike,
} from "./installDetection";

/**
 * Unit tests for the PWA install-UX eligibility rules (pure functions over a
 * WindowLike — no browser needed) plus source guards for the
 * beforeinstallprompt lifecycle in the provider.
 */
export function runInstallPromptDetectionTests() {
  console.log("=== PWA INSTALL PROMPT DETECTION TESTS ===");

  const win = (overrides: Partial<WindowLike> = {}): WindowLike & { storage: Map<string, string> } => {
    const storage = new Map<string, string>();
    return {
      navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128" },
      matchMedia: () => ({ matches: false }),
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
      },
      storage,
      ...overrides,
    };
  };
  const android = () => win({ navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/128", userAgentData: { mobile: true } } });
  const iphone = () => win({ navigator: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Safari/604.1", maxTouchPoints: 5 } });

  // 1. Desktop: never the mobile popup, never the header button without an event
  {
    const desktop = { isStandalone: false, isMobile: false, isIPad: false, isIOS: false, canInstallNative: true, dismissalActive: false, pathname: "/" };
    assert.strictEqual(shouldShowMobileSheet(desktop), false, "no mobile sheet on desktop");
    assert.strictEqual(shouldShowDesktopInstallButton(desktop), true, "desktop button when BIP captured");
    assert.strictEqual(
      shouldShowDesktopInstallButton({ ...desktop, canInstallNative: false }),
      false,
      "no desktop button without beforeinstallprompt",
    );
    console.log("  ✅ PASS: 1. desktop — no popup; header action only with a real install event");
  }

  // 2. Mobile + installable (Android/Chromium): sheet may appear
  {
    assert.strictEqual(isMobileDevice(android()), true, "android is mobile");
    const eligible = { isStandalone: false, isMobile: true, isIPad: false, isIOS: false, canInstallNative: true, dismissalActive: false, pathname: "/" };
    assert.strictEqual(shouldShowMobileSheet(eligible), true);
    console.log("  ✅ PASS: 2. mobile + beforeinstallprompt — sheet eligible");
  }

  // 3. Already installed (standalone / display-mode): nothing, ever
  {
    const installedWin = win({ matchMedia: (q: string) => ({ matches: q.includes("standalone") }) });
    assert.strictEqual(isStandaloneMode(installedWin), true, "display-mode standalone detected");
    assert.strictEqual(isStandaloneMode(win({ navigator: { userAgent: "iPhone", standalone: true } })), true, "navigator.standalone detected");
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: true, isMobile: true, isIPad: false, isIOS: false, canInstallNative: true, dismissalActive: false, pathname: "/" }),
      false,
    );
    assert.strictEqual(shouldShowDesktopInstallButton({ isStandalone: true, isMobile: false, isIOS: false, canInstallNative: true }), false);
    console.log("  ✅ PASS: 3. installed app — no sheet, no header action");
  }

  // 4. Dismissal persisted + cooldown
  {
    const w = win();
    assert.strictEqual(getDismissedAt(w), null, "no dismissal initially");
    const dismissedAt = Date.now() - 1000;
    setDismissedAt(w, dismissedAt);
    assert.strictEqual(getDismissedAt(w), dismissedAt, "dismissal persisted");
    assert.strictEqual(isDismissalActive(getDismissedAt(w), Date.now()), true, "cooldown active immediately after");
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: false, isMobile: true, isIPad: false, isIOS: false, canInstallNative: true, dismissalActive: true, pathname: "/" }),
      false,
      "no immediate re-prompt",
    );
    const later = dismissedAt + INSTALL_DISMISSAL_COOLDOWN_MS + 1;
    assert.strictEqual(isDismissalActive(dismissedAt, later), false, "cooldown expires");
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: false, isMobile: true, isIPad: false, isIOS: false, canInstallNative: true, dismissalActive: false, pathname: "/" }),
      true,
    );
    console.log("  ✅ PASS: 4. dismissal persisted; no immediate re-prompt; cooldown expiry re-enables");
  }

  // 5. beforeinstallprompt lifecycle (source guards on the provider)
  {
    const provider = readFileSync(resolve(process.cwd(), "src/components/pwa/InstallPromptProvider.tsx"), "utf8");
    assert.ok(provider.includes('addEventListener("beforeinstallprompt"'), "event captured");
    assert.ok(/event\.preventDefault\(\)/.test(provider), "default prevented so we control timing");
    assert.ok(/await event\.prompt\(\)/.test(provider), "native prompt invoked via the captured event");
    assert.ok(/bipEventRef\.current = null/.test(provider), "event cleared after use (single-use)");
    assert.ok(provider.includes('addEventListener("appinstalled"'), "appinstalled hides all install UI");
    console.log("  ✅ PASS: 5. beforeinstallprompt — captured, native prompt invoked, cleared after use");
  }

  // 6. iOS: instructional sheet on iPhone AND iPad; never a fake native prompt
  {
    const ios = iphone();
    assert.strictEqual(isIOSDevice(ios), true, "iPhone detected");
    const ipadUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/17.4 Safari/605.1";
    const ipad = win({ navigator: { userAgent: ipadUA, maxTouchPoints: 5 } });
    assert.strictEqual(isIPadDevice(ipad), true, "iPadOS (Mac UA + touch) detected");
    assert.strictEqual(isMobileDevice(ipad), false, "iPad is not classified as a phone");
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: false, isMobile: false, isIPad: true, isIOS: true, canInstallNative: false, dismissalActive: false, pathname: "/" }),
      true,
      "iPad Safari gets the instructional sheet",
    );
    assert.strictEqual(
      shouldShowDesktopInstallButton({ isStandalone: false, isMobile: false, isIOS: true, canInstallNative: false }),
      false,
      "iOS never gets a native-prompt button",
    );
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: false, isMobile: false, isIPad: true, isIOS: true, canInstallNative: true, dismissalActive: false, pathname: "/" }),
      false,
      "iPad never pairs the sheet with a native prompt path",
    );
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: true, isMobile: false, isIPad: true, isIOS: true, canInstallNative: false, dismissalActive: false, pathname: "/" }),
      false,
      "installed iPad gets nothing",
    );
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: false, isMobile: true, isIPad: false, isIOS: true, canInstallNative: false, dismissalActive: false, pathname: "/" }),
      true,
      "iPhone gets the instructional sheet without beforeinstallprompt",
    );
    const sheet = readFileSync(resolve(process.cwd(), "src/components/pwa/InstallMobileSheet.tsx"), "utf8");
    assert.ok(sheet.includes("Add to Home Screen"), "Share → Add to Home Screen copy present");
    assert.ok(sheet.includes("const isIOSInstructional = ctx.isIOS && !ctx.canInstallNative"), "iOS path never calls the native prompt");
    console.log("  ✅ PASS: 6. iOS iPhone + iPad — instructional fallback only; no fake native prompt");
  }

  // 7. Suppressed routes + tablet/desktop classification + storage failure safety
  {
    for (const p of ["/checkout", "/cart", "/admin/orders", "/login", "/reseller/wallets"]) {
      assert.strictEqual(isInstallPromptSuppressedPath(p), true, p + " suppressed");
    }
    assert.strictEqual(isInstallPromptSuppressedPath("/products"), false, "storefront allowed");
    assert.strictEqual(
      shouldShowMobileSheet({ isStandalone: false, isMobile: true, isIPad: false, isIOS: false, canInstallNative: true, dismissalActive: false, pathname: "/checkout" }),
      false,
      "no sheet during checkout",
    );
    assert.strictEqual(isMobileDevice(win({ navigator: { userAgent: "iPad" } })), false, "iPad treated as tablet, not phone");
    assert.strictEqual(
      isMobileDevice(win({ navigator: { userAgent: "Mozilla/5.0 (Linux; Android 13; SM-X700) Chrome/128", userAgentData: { mobile: false } } })),
      false,
      "Android tablet: sheet not eligible (desktop action handles it via beforeinstallprompt)",
    );
    const broken = win({ localStorage: { getItem: () => { throw new Error("private"); }, setItem: () => { throw new Error("private"); } } });
    assert.strictEqual(getDismissedAt(broken), null, "storage read failure is safe");
    assert.doesNotThrow(() => setDismissedAt(broken, Date.now()), "storage write failure is safe");
    console.log("  ✅ PASS: 7. commerce/account routes suppressed; tablet classification correct; storage failures safe");
  }

  console.log("✅ ALL INSTALL PROMPT DETECTION TESTS PASSED!\n");
}

if (require.main === module) {
  runInstallPromptDetectionTests();
}
