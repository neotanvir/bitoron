"use client";

/**
 * The offline page's retry affordance. Needs exactly one line of client
 * JavaScript (reload), so it lives in its own tiny client component and the
 * /offline route itself stays a prerenderable server component.
 */
export default function OfflineRetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="rounded-full bg-primary-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
    >
      Try again
    </button>
  );
}
