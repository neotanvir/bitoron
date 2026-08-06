import "server-only";
import { CloudinaryProvider } from "./providers/cloudinary";
import type { MediaProvider, MediaProviderName } from "./types";

/**
 * Every registered provider. Adding Cloudflare R2 / Supabase Storage / S3
 * later means implementing `MediaProvider` in `./providers/<name>.ts` and
 * adding one line here — nothing else in the app changes.
 */
const providers: Partial<Record<MediaProviderName, MediaProvider>> = {
  cloudinary: new CloudinaryProvider(),
};

const DEFAULT_PROVIDER: MediaProviderName =
  (process.env.MEDIA_PROVIDER as MediaProviderName | undefined) ?? "cloudinary";

export function getMediaProvider(name: MediaProviderName = DEFAULT_PROVIDER): MediaProvider {
  const provider = providers[name];
  if (!provider) {
    throw new Error(
      `Media provider "${name}" is not implemented yet. Available: ${Object.keys(providers).join(", ")}.`,
    );
  }
  return provider;
}
