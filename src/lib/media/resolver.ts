/**
 * The one place components should ask "what URL do I render for this image?"
 * — never read `.url` off a ProductImage/MediaAsset directly. Today this
 * mostly just returns the stored URL, but centralizing it means a future
 * provider swap, CDN rewrite, or on-the-fly transform is a change here, not
 * a hunt through every component that renders a product image.
 *
 * Prefers a linked MediaAsset's `publicUrl` (the provider-abstracted value)
 * when the caller's query included it; falls back to the legacy `url`
 * column for the ~all existing rows uploaded before MediaAsset existed.
 * No server-only I/O here — safe to import from client components.
 */

interface MediaLikeObject {
  url?: string | null;
  mediaAsset?: { publicUrl: string } | null;
}

export type MediaLike = MediaLikeObject | string | null | undefined;

export function getMediaUrl(image: MediaLike, fallback = ""): string {
  if (!image) return fallback;
  if (typeof image === "string") return image || fallback;
  return image.mediaAsset?.publicUrl || image.url || fallback;
}

/** Same resolution, applied across a list — drops entries that resolve to nothing. */
export function getMediaUrls(images: MediaLike[] | null | undefined): string[] {
  if (!images) return [];
  return images.map((image) => getMediaUrl(image)).filter(Boolean);
}
