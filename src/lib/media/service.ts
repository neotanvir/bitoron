import "server-only";
import { prisma } from "@/lib/prisma";
import { getMediaProvider } from "./registry";
import type { MediaProviderName, UploadInput } from "./types";

export interface UploadedMedia {
  mediaAssetId: string;
  url: string;
  provider: MediaProviderName;
}

/**
 * The one place upload actions should call. Uploads through the configured
 * provider, then persists a MediaAsset row so the asset is tracked
 * independently of whichever provider happens to hold the file — callers
 * store the returned `mediaAssetId` alongside their own `url` field.
 */
export async function uploadMedia(input: UploadInput, providerName?: MediaProviderName): Promise<UploadedMedia> {
  const provider = getMediaProvider(providerName);
  const reference = await provider.upload(input);

  const asset = await prisma.mediaAsset.create({
    data: {
      provider: reference.provider.toUpperCase() as "CLOUDINARY",
      providerId: reference.providerId,
      originalUrl: reference.originalUrl,
      publicUrl: reference.publicUrl,
      mimeType: reference.mimeType ?? undefined,
      width: reference.width ?? undefined,
      height: reference.height ?? undefined,
      bytes: reference.bytes ?? undefined,
      folder: input.folder ?? undefined,
    },
  });

  return { mediaAssetId: asset.id, url: reference.publicUrl, provider: reference.provider };
}

/** Best-effort delete of the underlying provider file for a MediaAsset. Does not touch the MediaAsset row itself — callers decide that. */
export async function deleteMediaAsset(mediaAssetId: string): Promise<void> {
  const asset = await prisma.mediaAsset.findUnique({ where: { id: mediaAssetId } });
  if (!asset) return;
  const providerName = asset.provider.toLowerCase() as MediaProviderName;
  await getMediaProvider(providerName).delete(asset.providerId);
}
