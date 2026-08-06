import "server-only";
import { cloudinary } from "@/lib/cloudinary";
import type { MediaProvider, MediaReference, UploadInput } from "../types";

export class CloudinaryProvider implements MediaProvider {
  readonly name = "cloudinary" as const;

  async upload(input: UploadInput): Promise<MediaReference> {
    const dataUri = `data:${input.mimeType};base64,${input.buffer.toString("base64")}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: input.folder ?? "bitoron/media",
      resource_type: "image",
    });

    return {
      provider: "cloudinary",
      providerId: result.public_id,
      originalUrl: result.secure_url,
      publicUrl: result.secure_url,
      mimeType: input.mimeType,
      width: result.width ?? null,
      height: result.height ?? null,
      bytes: result.bytes ?? null,
    };
  }

  async delete(providerId: string): Promise<void> {
    await cloudinary.uploader.destroy(providerId);
  }
}
