"use server";

import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { requireRole } from "@/lib/auth/serverAuth";

const UPLOAD_SUBDIR = path.join("uploads", "media");
const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8MB

function safeExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return /^\.(jpg|jpeg|png|gif|webp|avif|svg)$/.test(ext) ? ext : ".jpg";
}

/**
 * Persists an admin-uploaded image to the server's local filesystem
 * (public/uploads/media) and returns its real, reloadable URL — replacing
 * the previous behavior of storing a browser-only `blob:` object URL, which
 * broke as soon as the page was reloaded or reopened in a new session.
 *
 * Known limitation: on Hostinger, `public/` is part of the git-built
 * filesystem, so files written here persist only until the next deploy
 * (a fresh `git push` rebuild replaces the filesystem). Durable storage
 * across deploys would need an external object store (S3/Supabase Storage);
 * out of scope without those credentials — flagged, not silently hidden.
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
    const filename = `${Date.now()}-${randomUUID()}${safeExtension(file.name)}`;
    const uploadDir = path.join(process.cwd(), "public", UPLOAD_SUBDIR);
    await mkdir(uploadDir, { recursive: true });
    await writeFile(path.join(uploadDir, filename), bytes);

    return { success: true, url: `/${UPLOAD_SUBDIR.replace(/\\/g, "/")}/${filename}`, name: file.name };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to upload image.";
    return { success: false, error: message };
  }
}
