"use server";

import { requireRole } from "@/lib/auth/serverAuth";
import { uploadMedia } from "@/lib/media/service";

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8MB
const UPLOAD_FOLDER = "bitoron/media";

/**
 * Persists an admin-uploaded image through the provider-agnostic media layer
 * (`@/lib/media`) — currently backed by Cloudinary, but callers here never
 * talk to Cloudinary directly. Returns both the renderable URL and the
 * MediaAsset id, so callers can link a ProductImage to it.
 */
export async function uploadMediaFileAction(
  formData: FormData,
): Promise<
  { success: true; url: string; name: string; mediaAssetId: string } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return { success: false, error: "No file provided." };
    }
    if (!file.type.startsWith("image/")) {
      return { success: false, error: "Only image files are allowed." };
    }
    if (file.size > MAX_FILE_BYTES) {
      return { success: false, error: "Image is too large (max 8MB)." };
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadMedia({
      buffer,
      filename: file.name,
      mimeType: file.type,
      folder: UPLOAD_FOLDER,
    });

    return { success: true, url: uploaded.url, name: file.name, mediaAssetId: uploaded.mediaAssetId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to upload image.";
    return { success: false, error: message };
  }
}
