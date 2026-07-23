/**
 * Pure helpers that build share / deep-link URLs for a product. Framework-
 * agnostic and side-effect free — the components only call these and open the
 * returned string. Keeping the URL shapes here means share behaviour has a
 * single source of truth and is trivial to adjust.
 */

export interface ShareInput {
  /** Absolute or site-relative product URL. */
  url: string;
  /** Product name. */
  name: string;
  /** Optional marketing caption to pre-fill social posts. */
  caption?: string;
}

/** WhatsApp deep link with a pre-filled message (name + url + caption). */
export function buildWhatsAppUrl({ url, name, caption }: ShareInput): string {
  const message = caption
    ? `${caption}\n\n${name} — ${url}`
    : `Check out ${name} on Bitoron.bd — ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/** Facebook share dialog URL. */
export function buildFacebookShareUrl({ url }: ShareInput): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
}

/** Messenger share URL (opens the send dialog with the product link). */
export function buildMessengerUrl({ url }: ShareInput): string {
  return `https://www.facebook.com/dialog/send?app_id=0&link=${encodeURIComponent(
    url,
  )}&redirect_uri=${encodeURIComponent(url)}`;
}

/** Plain text suitable for copy-to-clipboard. */
export function buildCopyText({ url, name, caption }: ShareInput): string {
  return caption ? `${caption}\n\n${name} — ${url}` : `${name} — ${url}`;
}
