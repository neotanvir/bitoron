"use server";

import { requireRole } from "@/lib/auth/serverAuth";
import { uploadMedia } from "@/lib/media/service";
import { prisma } from "@/lib/prisma";

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8MB
const UPLOAD_FOLDER = "bitoron/media";

export interface AdminMediaAssetItem {
  id: string;
  url: string;
  provider: string;
  providerId: string;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  bytes: number | null;
  folder: string | null;
  createdAt: string;
  attachedProducts: Array<{ id: string; name: string; slug: string }>;
}

export interface GetAdminMediaAssetsInput {
  folder?: string;
  search?: string;
  page?: number;
  limit?: number;
}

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

/**
 * Uploads a product-specific image directly into `bitoron/products/{productId}`
 * through the provider-agnostic media layer (`@/lib/media`). Creates a MediaAsset
 * row with folder = `bitoron/products/{productId}`.
 */
export async function uploadProductImageAction(
  formData: FormData,
  productId?: string,
): Promise<
  { success: true; url: string; name: string; mediaAssetId: string; folder: string } | { success: false; error: string }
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

    const rawProductId = productId || (formData.get("productId") as string | null);
    const sanitizedProductId = rawProductId ? rawProductId.trim().replace(/[^a-zA-Z0-9_-]/g, "") : undefined;

    const targetFolder = sanitizedProductId ? `bitoron/products/${sanitizedProductId}` : UPLOAD_FOLDER;

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadMedia({
      buffer,
      filename: file.name,
      mimeType: file.type,
      folder: targetFolder,
    });

    return {
      success: true,
      url: uploaded.url,
      name: file.name,
      mediaAssetId: uploaded.mediaAssetId,
      folder: targetFolder,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to upload image.";
    return { success: false, error: message };
  }
}

/**
 * Fetches server-backed MediaAssets from PostgreSQL Prisma DB for the Admin Media Library.
 * Supports filtering by folder, live search, and pagination.
 */
import { Prisma } from "@prisma/client";

export async function getAdminMediaAssetsAction(
  input: GetAdminMediaAssetsInput = {},
): Promise<
  | { success: true; assets: AdminMediaAssetItem[]; folders: string[]; totalCount: number }
  | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const where: Prisma.MediaAssetWhereInput = {};

    if (input.folder) {
      const trimmedFolder = input.folder.trim();
      if (trimmedFolder.endsWith("/*")) {
        const prefix = trimmedFolder.slice(0, -2);
        where.folder = { startsWith: prefix };
      } else {
        where.folder = trimmedFolder;
      }
    }

    if (input.search) {
      const search = input.search.trim();
      where.OR = [
        { providerId: { contains: search, mode: "insensitive" } },
        { folder: { contains: search, mode: "insensitive" } },
        { publicUrl: { contains: search, mode: "insensitive" } },
        { productImages: { some: { product: { name: { contains: search, mode: "insensitive" } } } } },
      ];
    }

    const page = Math.max(1, input.page || 1);
    const limit = Math.min(500, Math.max(1, input.limit || 200));
    const skip = (page - 1) * limit;

    const [rawAssets, totalCount, folderGroups] = await Promise.all([
      prisma.mediaAsset.findMany({
        where,
        include: {
          productImages: {
            select: {
              product: {
                select: { id: true, name: true, slug: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.mediaAsset.count({ where }),
      prisma.mediaAsset.findMany({
        select: { folder: true },
        distinct: ["folder"],
      }),
    ]);

    const folders = Array.from(
      new Set(folderGroups.map((g) => g.folder).filter((f): f is string => Boolean(f)))
    ).sort();

    const assets: AdminMediaAssetItem[] = rawAssets.map((asset) => {
      const productMap = new Map<string, { id: string; name: string; slug: string }>();
      for (const pi of asset.productImages) {
        if (pi.product && !productMap.has(pi.product.id)) {
          productMap.set(pi.product.id, pi.product);
        }
      }
      return {
        id: asset.id,
        url: asset.publicUrl || asset.originalUrl,
        provider: asset.provider,
        providerId: asset.providerId,
        mimeType: asset.mimeType,
        width: asset.width,
        height: asset.height,
        bytes: asset.bytes,
        folder: asset.folder,
        createdAt: asset.createdAt.toISOString(),
        attachedProducts: Array.from(productMap.values()),
      };
    });

    return { success: true, assets, folders, totalCount };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch media assets.";
    return { success: false, error: message };
  }
}

/**
 * Safely deletes a MediaAsset row if it is not currently referenced by any ProductImage.
 */
export async function deleteAdminMediaAssetAction(
  mediaAssetId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const asset = await prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      include: { productImages: true },
    });

    if (!asset) {
      return { success: false, error: "Media asset not found." };
    }

    if (asset.productImages.length > 0) {
      return {
        success: false,
        error: `Cannot delete media asset because it is currently linked to ${asset.productImages.length} product(s). Remove the reference from the product gallery first.`,
      };
    }

    await prisma.mediaAsset.delete({ where: { id: mediaAssetId } });

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete media asset.";
    return { success: false, error: message };
  }
}
