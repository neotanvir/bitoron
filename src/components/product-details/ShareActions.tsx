"use client";

import { useState } from "react";
import { Share2, Link2, Check, MessageCircle, ThumbsUp, Send } from "lucide-react";
import { useToast } from "@/components/ui/ToastProvider";
import {
  buildWhatsAppUrl,
  buildMessengerUrl,
  buildFacebookShareUrl,
  buildCopyText,
  type ShareInput,
} from "@/data/product-share";

interface ShareActionsProps {
  share: ShareInput;
  /** Compact renders icon-only buttons in a row (used beside the CTAs). */
  compact?: boolean;
}

/** Opens a URL in a popup so users keep their place on the page. */
function openShare(url: string) {
  if (typeof window === "undefined") return;
  window.open(url, "_blank", "noopener,noreferrer,width=620,height=600");
}

/**
 * Share actions for a product. Uses the native Web Share API where available
 * (mostly mobile), otherwise falls back to WhatsApp / Messenger / Facebook
 * deep links. Also offers copy-to-clipboard.
 */
export default function ShareActions({ share, compact = false }: ShareActionsProps) {
  const [copied, setCopied] = useState(false);
  const { success, error } = useToast();

  async function handleNativeShare() {
    const text = buildCopyText(share);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: share.name, text, url: share.url });
        return;
      } catch {
        // User cancelled or share failed — fall through to no-op.
      }
    }
    // No native share: copy as a graceful fallback.
    await handleCopy();
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildCopyText(share));
      setCopied(true);
      success("Product info & link copied to clipboard!");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      error("Failed to copy link to clipboard");
    }
  }

  const iconBtn =
    "flex size-10 items-center justify-center rounded-full border border-gray-200 bg-white text-ink-600 transition hover:border-primary-300 hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

  if (compact) {
    return (
      <div className="flex items-center gap-2" role="group" aria-label="Share this product">
        <button type="button" onClick={handleNativeShare} aria-label="Share" className={iconBtn}>
          <Share2 className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => openShare(buildWhatsAppUrl(share))}
          aria-label="Share on WhatsApp"
          className={iconBtn}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => openShare(buildMessengerUrl(share))}
          aria-label="Share on Messenger"
          className={iconBtn}
        >
          <Send className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => openShare(buildFacebookShareUrl(share))}
          aria-label="Share on Facebook"
          className={iconBtn}
        >
          <ThumbsUp className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Link copied" : "Copy link"}
          className={iconBtn}
        >
          {copied ? (
            <Check className="size-4 text-success-600" aria-hidden="true" />
          ) : (
            <Link2 className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5" role="group" aria-label="Share this product">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => openShare(buildWhatsAppUrl(share))}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          WhatsApp
        </button>
        <button
          type="button"
          onClick={() => openShare(buildMessengerUrl(share))}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#0084FF] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0084FF]"
        >
          <Send className="size-4" aria-hidden="true" />
          Messenger
        </button>
        <button
          type="button"
          onClick={() => openShare(buildFacebookShareUrl(share))}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#1877F2] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1877F2]"
        >
          <ThumbsUp className="size-4" aria-hidden="true" />
          Facebook
        </button>
      </div>
      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex items-center justify-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 transition hover:border-primary-300 hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
      >
        {copied ? (
          <>
            <Check className="size-4 text-success-600" aria-hidden="true" />
            Link copied
          </>
        ) : (
          <>
            <Share2 className="size-4" aria-hidden="true" />
            Share / Copy link
          </>
        )}
      </button>
    </div>
  );
}
