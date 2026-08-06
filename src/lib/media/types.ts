/**
 * Provider-agnostic media types. Nothing outside `src/lib/media/` should
 * import a provider SDK (e.g. `cloudinary`) directly — go through
 * `MediaProvider` / `uploadMedia()` / `getMediaUrl()` instead, so swapping or
 * adding a storage backend later is a change here, not a change everywhere
 * an image is uploaded or rendered.
 */

export type MediaProviderName = "cloudinary" | "local" | "r2" | "s3" | "supabase";

/** A stored file, independent of which provider holds it. Mirrors the `MediaAsset` Prisma model. */
export interface MediaReference {
  provider: MediaProviderName;
  /** Provider-specific identifier (Cloudinary public_id, an S3 key, etc.) — needed for deletion/transforms, never for display. */
  providerId: string;
  /** The provider's own URL at upload time. */
  originalUrl: string;
  /** The URL the app should actually render. Usually equal to originalUrl today; kept separate so a resolver can rewrite it later (e.g. a custom CDN domain) without touching stored data. */
  publicUrl: string;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  bytes?: number | null;
}

export interface UploadInput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  /** Logical folder/album, e.g. "bitoron/products" — meaning is provider-defined. */
  folder?: string;
}

/** What every storage backend must implement to plug into the media layer. */
export interface MediaProvider {
  readonly name: MediaProviderName;
  upload(input: UploadInput): Promise<MediaReference>;
  /** Best-effort delete. Providers that can't/don't need to delete (e.g. local dev) may no-op. */
  delete(providerId: string): Promise<void>;
}
