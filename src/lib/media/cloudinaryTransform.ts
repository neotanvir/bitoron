/**
 * Cloudinary delivery-URL transformation layer (Performance Phase 1).
 *
 * Bitoron stores the ORIGINAL Cloudinary URL (and public id) and, by design,
 * never mutates them — this module only rewrites the DELIVERY URL at render
 * time so browsers download right-sized, auto-compressed derivatives:
 *
 *   f_auto  → serve WebP/AVIF when the browser supports it
 *   q_auto  → content-aware quality
 *   c_limit,w_<N> → scale down to at most N px wide, ONLY when the original
 *                   is larger. Aspect ratio is always preserved and the image
 *                   is never cropped (c_limit never crops, never upscales).
 *
 * Context-aware widths (do not apply one width everywhere):
 *   card            640  — product cards/category tiles (~320px CSS at 2x DPR)
 *   gallery-main   1200  — product detail main image (~600px CSS at 2x DPR)
 *   gallery-thumb   192  — gallery thumbnail strip (~96px CSS at 2x DPR)
 *   gallery-lightbox 1600 — fullscreen lightbox cap
 *   hero-desktop   1600  — homepage hero slide. The hero sits beside the
 *                          272px category sidebar inside the 1280px
 *                          container, so it renders at ~928px CSS; 1600
 *                          covers it comfortably past 1.5x DPR.
 *   hero-mobile     720  — portrait (9/10) hero slide at ~358px CSS wide
 *                          on a 390px viewport — 720 covers 2x DPR exactly;
 *                          higher-density phones display it at ~1.9x, which
 *                          is visually indistinguishable for this content
 *                          (and source uploads are ~1080px wide, so larger
 *                          candidates never carried extra pixels anyway).
 *   banner-desktop 1280  — promo banner in the 2-column grid (~600px CSS).
 *   banner-mobile  1080  — full-width promo banner (~358px CSS) at 3x DPR.
 *
 * Safety rules:
 *   - Only https URLs on res.cloudinary.com are touched.
 *   - SVGs are passed through untouched (f_auto is pointless for vector
 *     sources and SVG behaviour must stay exactly as-is).
 *   - URLs that ALREADY carry transformations between /upload/ and the
 *     public id are returned unchanged (never double-apply).
 *   - Local paths (/products/…svg) and any other host are untouched.
 *
 * Pure and dependency-free — safe to import from client components.
 */

export type CloudinaryImageContext =
  | "card"
  | "gallery-main"
  | "gallery-thumb"
  | "gallery-lightbox"
  | "hero-desktop"
  | "hero-mobile"
  | "banner-desktop"
  | "banner-mobile";

const CONTEXT_WIDTHS: Record<CloudinaryImageContext, number> = {
  card: 640,
  "gallery-main": 1200,
  "gallery-thumb": 192,
  "gallery-lightbox": 1600,
  "hero-desktop": 1600,
  "hero-mobile": 720,
  "banner-desktop": 1280,
  "banner-mobile": 1080,
};

const CLOUDINARY_HOST = "res.cloudinary.com";
const UPLOAD_MARKER = "/image/upload/";

/** A path segment that looks like existing Cloudinary transformations (e.g. `w_100`, `f_auto,q_auto`). */
function looksLikeTransformation(segment: string): boolean {
  return segment
    .split(",")
    .every((part) => /^[a-z][a-z0-9]*_[^/]+$/i.test(part));
}

/**
 * The delivery codec a source is rendered with. `f_auto` negotiates
 * WebP/JPEG per browser — but this account's `f_auto` never selects AVIF,
 * even for AVIF-capable browsers (verified against real Chromium), while
 * explicit `f_avif` works. Callers that can express format fallback (e.g.
 * `<picture><source type="image/avif">` + a WebP `<source>`/`<img>`) use
 * `f_avif` for the first candidate to cut the LCP image roughly in half
 * again; everyone else keeps the fully-negotiated `f_auto`.
 */
export type CloudinaryDeliveryCodec = "f_auto" | "f_avif";

/**
 * Returns the delivery-optimised URL for a Cloudinary source, or the input
 * unchanged for anything else (local paths, SVGs, other hosts, or URLs that
 * already contain transformations).
 */
export function cloudinaryDeliveryUrl(
  url: string | null | undefined,
  context: CloudinaryImageContext,
): string {
  if (!url) return url ?? "";
  return transformAtWidth(url, CONTEXT_WIDTHS[context]) ?? url.trim();
}

/**
 * The delivery URL at an explicit width, or null when the source must be left
 * alone (not https Cloudinary, an SVG, a fetch/raw URL, or already transformed).
 * Shared by `cloudinaryDeliveryUrl` and `cloudinarySrcSet` so both apply exactly
 * the same safety rules.
 */
function transformAtWidth(
  url: string,
  width: number,
  codec: CloudinaryDeliveryCodec = "f_auto",
): string | null {
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://")) return null;
  if (!trimmed.includes(`://${CLOUDINARY_HOST}/`)) return null;

  const uploadIndex = trimmed.indexOf(UPLOAD_MARKER);
  if (uploadIndex === -1) return null; // e.g. /image/fetch/ or raw file — leave alone

  const afterUpload = trimmed.slice(uploadIndex + UPLOAD_MARKER.length);
  if (!afterUpload) return null;

  // Preserve SVG behaviour: no format/quality games on vector sources.
  const path = afterUpload.slice(afterUpload.lastIndexOf("/") + 1);
  if (path.toLowerCase().endsWith(".svg")) return null;

  const firstSegment = afterUpload.split("/")[0];
  if (looksLikeTransformation(firstSegment)) return null; // already transformed

  const transformation = `${codec},q_auto,c_limit,w_${width}`;
  const prefix = trimmed.slice(0, uploadIndex + UPLOAD_MARKER.length);
  return `${prefix}${transformation}/${afterUpload}`;
}

/**
 * A `srcset` of width-limited Cloudinary derivatives, so the browser downloads
 * the smallest candidate that still covers the rendered size at the device's
 * pixel density — instead of one fixed width for every screen.
 *
 * Returns undefined for any source `cloudinaryDeliveryUrl` would leave
 * untouched (local paths, SVGs, other hosts, already-transformed URLs); callers
 * then render a plain `src` exactly as before. `c_limit` never upscales, so a
 * candidate wider than the original simply serves the original's width.
 */
export function cloudinarySrcSet(
  url: string | null | undefined,
  widths: readonly number[],
  codec: CloudinaryDeliveryCodec = "f_auto",
): string | undefined {
  if (!url || widths.length === 0) return undefined;
  const candidates: string[] = [];
  for (const width of widths) {
    const transformed = transformAtWidth(url, width, codec);
    if (!transformed) return undefined;
    candidates.push(`${transformed} ${width}w`);
  }
  return candidates.join(", ");
}

/**
 * AVIF candidates for sources that have a negotiated fallback behind them
 * (`<source type="image/avif">` before a WebP/f_auto source or img). This
 * account's `f_auto` never selects AVIF, so the explicit codec is the only
 * way AVIF-capable browsers (the large majority, especially on Android) get
 * the ~45% smaller file. Same safety rules as `cloudinarySrcSet`.
 */
export function cloudinaryAvifSrcSet(
  url: string | null | undefined,
  widths: readonly number[],
): string | undefined {
  return cloudinarySrcSet(url, widths, "f_avif");
}
