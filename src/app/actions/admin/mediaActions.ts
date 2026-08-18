"use server";

import { requireRole } from "@/lib/auth/serverAuth";
import { uploadMedia } from "@/lib/media/service";
import { ensureProductMediaFolder } from "@/lib/media/productFolder";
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
  /** MediaFolder id — filters to that registered folder's cloudinaryFolder. Takes precedence over `folder`. */
  folderId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

/** One entry in the Media Library folder tree (Stage 3F display layer). */
export interface MediaFolderTreeItem {
  /** Selection key: MediaFolder.id for registered folders, `raw:{path}` otherwise. */
  id: string;
  /** Human-friendly label ("RGB Sunset Projection Lamp", "General Uploads", …). */
  label: string;
  /** The underlying Cloudinary folder path (filter value). */
  folder: string;
  assetCount: number;
  /** Owning product for registered product folders. */
  productId?: string;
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

    // Stage 3F: uploads resolve their destination through the product's
    // registered MediaFolder (creating the registration on first use for
    // existing products). Draft products whose row doesn't exist yet
    // (pre-allocated id) upload to the bare folder; the registration at
    // product-create adopts that path so images stay together.
    let targetFolder = UPLOAD_FOLDER;
    if (sanitizedProductId) {
      const product = await prisma.product.findUnique({
        where: { id: sanitizedProductId },
        select: { name: true },
      });
      targetFolder = product
        ? await ensureProductMediaFolder(prisma, sanitizedProductId, product.name)
        : `bitoron/products/${sanitizedProductId}`;
    }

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
  | { success: true; assets: AdminMediaAssetItem[]; folders: MediaFolderTreeItem[]; totalCount: number }
  | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const where: Prisma.MediaAssetWhereInput = {};

    if (input.folderId) {
      // Registered-folder filter — resolves the immutable cloudinaryFolder
      // server-side; the client never handles raw paths for these.
      const registered = await prisma.mediaFolder.findUnique({
        where: { id: input.folderId },
        select: { cloudinaryFolder: true },
      });
      where.folder = registered?.cloudinaryFolder ?? "__none__";
    } else if (input.folder) {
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

    const [rawAssets, totalCount, folderGroups, registeredFolders, folderCounts] = await Promise.all([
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
      prisma.mediaFolder.findMany({
        where: { type: "PRODUCT" },
        select: { id: true, displayName: true, cloudinaryFolder: true, productId: true },
        orderBy: { displayName: "asc" },
      }),
      prisma.mediaAsset.groupBy({ by: ["folder"], _count: { _all: true } }),
    ]);

    // Stage 3F display layer: registered MediaFolders are the source of truth
    // for labels; raw folders without a registration (flat legacy folders,
    // orphaned draft uploads) fall back to static friendly labels.
    const FLAT_LABELS: Record<string, string> = {
      "bitoron/media": "General Uploads",
      "bitoron/products": "Legacy Product Uploads",
      "bitoron/deposit-proofs": "Deposit Proofs",
    };
    const countByFolder = new Map(folderCounts.map((g) => [g.folder, g._count._all]));
    const registeredByPath = new Map(registeredFolders.map((f) => [f.cloudinaryFolder, f]));

    const tree: MediaFolderTreeItem[] = registeredFolders.map((f) => ({
      id: f.id,
      label: f.displayName,
      folder: f.cloudinaryFolder,
      assetCount: countByFolder.get(f.cloudinaryFolder) ?? 0,
      productId: f.productId ?? undefined,
    }));

    for (const g of folderGroups) {
      const path = g.folder;
      if (!path || registeredByPath.has(path)) continue;
      const base = path.split("/").pop() || path;
      tree.push({
        id: `raw:${path}`,
        label: FLAT_LABELS[path] ?? (path.startsWith("bitoron/products/") ? `Unlinked (${base})` : base),
        folder: path,
        assetCount: countByFolder.get(path) ?? 0,
      });
    }
    tree.sort((a, b) => a.label.localeCompare(b.label));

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

    return { success: true, assets, folders: tree, totalCount };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch media assets.";
    return { success: false, error: message };
  }
}

/**
 * Resolves a product's registered MediaFolder (Stage 3F) for display and
 * folder-shortcut filtering. Returns null when none exists yet (e.g. draft
 * products created before the backfill) — callers fall back to the raw
 * `bitoron/products/{productId}` composition.
 */
export async function getProductMediaFolderAction(
  productId: string,
): Promise<
  { success: true; folder: { id: string; displayName: string; cloudinaryFolder: string } | null } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const folder = await prisma.mediaFolder.findUnique({
      where: { productId },
      select: { id: true, displayName: true, cloudinaryFolder: true },
    });
    return { success: true, folder };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch product media folder.";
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
