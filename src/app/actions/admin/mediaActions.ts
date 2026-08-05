"use server";

import { requireRole } from "@/lib/auth/serverAuth";
import { cloudinary } from "@/lib/cloudinary";

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8MB
const UPLOAD_FOLDER = "bitoron/media";

/**
 * Persists an admin-uploaded image to Cloudinary and returns its real,
 * durable URL — replacing the previous behavior of storing a browser-only
 * `blob:` object URL (broke on reload) and, before that, writing to the
 * local filesystem (wiped on every Hostinger redeploy, since `public/` is
 * part of the git-built output). Cloudinary storage survives both.
 */
export async function uploadMediaFileAction(
  formData: FormData,
): Promise<{ success: true; url: string; name: string } | { success: false; error: string }> {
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

    const bytes = Buffer.from(await file.arrayBuffer());
    const dataUri = `data:${file.type};base64,${bytes.toString("base64")}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: UPLOAD_FOLDER,
      resource_type: "image",
    });

    return { success: true, url: result.secure_url, name: file.name };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to upload image.";
    return { success: false, error: message };
  }
}
