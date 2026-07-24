"use client";

import { useState } from "react";
import { Copy, Check, Ticket } from "lucide-react";

interface CouponPromoProps {
  /** Coupon code to display and copy. */
  code: string;
  /** Human description shown beside the code. */
  description?: string;
}

/**
 * Presentational coupon block: a code pill with a copy-to-clipboard action.
 * No backend integration — copying is the only behaviour. (Distinct from the
 * functional checkout `CouponInput`, which applies/removes a coupon.)
 */
export default function CouponPromo({ code, description }: CouponPromoProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable (insecure context); fall back silently.
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {description && (
        <p className="text-sm font-semibold text-ink-800">{description}</p>
      )}
      <div className="flex items-center gap-2">
        <span
          className="flex flex-1 items-center gap-2 rounded-xl border border-dashed border-primary-300 bg-primary-50/50 px-3.5 py-2.5 font-mono text-sm font-semibold tracking-wide text-primary-700"
          aria-label={`Coupon code ${code}`}
        >
          <Ticket className="size-4 shrink-0 text-primary-500" aria-hidden="true" />
          {code}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Coupon code copied" : "Copy coupon code"}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
            copied
              ? "bg-success-500 text-white"
              : "bg-ink-900 text-white hover:bg-black"
          }`}
        >
          {copied ? (
            <>
              <Check className="size-4" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="size-4" aria-hidden="true" />
              Copy
            </>
          )}
        </button>
      </div>
    </div>
  );
}
