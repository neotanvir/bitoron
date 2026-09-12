import type { Metadata } from "next";
import Link from "next/link";
import OfflineRetryButton from "./OfflineRetryButton";

export const metadata: Metadata = {
  title: "You're offline — Bitoron.bd",
  robots: { index: false, follow: false },
};

/**
 * Canonical offline landing page (PWA Phase 3).
 *
 * Deliberately inert: no auth, no database reads, no API calls, no session
 * chrome assumptions — just an explanation and a retry. It never pretends
 * orders or payments can proceed offline.
 *
 * Note: the service worker does NOT cache this route — when actually
 * offline, failed navigations get the synthetic inline offline document
 * from sw.js (zero personalization surface). This page exists as the
 * canonical, crawlable-safe destination if a user reaches /offline while
 * online.
 */
export default function OfflinePage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-primary-50/40 px-4 py-16">
      <div className="max-w-md rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-extrabold tracking-tight text-ink-900">You&apos;re offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-500">
          Bitoron.bd needs an internet connection. Browsing, placing orders, and payments
          don&apos;t work offline — nothing has been charged and no order was placed.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <OfflineRetryButton />
          <Link
            href="/"
            className="rounded-full border border-gray-200 px-6 py-2.5 text-sm font-semibold text-ink-700 transition-colors hover:border-primary-300 hover:text-primary-600"
          >
            Go to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
