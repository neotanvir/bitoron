"use client";

import { useEffect } from "react";

/**
 * Registers the Bitoron service worker (public/sw.js, scope "/").
 *
 * - Production builds only: dev's frequent rebuilds churn sw.js and make
 *   cache behaviour misleading while developing.
 * - Runs on window "load" so it never competes with hydration or first
 *   paint; registration itself is idempotent per scope in every browser.
 * - KILL SWITCH: deploy with NEXT_PUBLIC_ENABLE_SW=false (build-time
 *   inlined) and this component instead UNREGISTERS every existing
 *   Bitoron service worker on the browser — removing already-installed
 *   workers, not just stopping new registrations.
 * - Every failure path is swallowed: the storefront must work identically
 *   whether or not a service worker ever registers.
 */
export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const enableSw = process.env.NEXT_PUBLIC_ENABLE_SW;

    const register = async () => {
      try {
        if (enableSw === "false") {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((registration) => registration.unregister()));
          return;
        }
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      } catch {
        // Best effort only — never surface, never break the app.
      }
    };

    if (document.readyState === "complete") {
      void register();
    } else {
      window.addEventListener("load", register, { once: true });
    }
  }, []);

  return null;
}
