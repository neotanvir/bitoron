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
  /** MediaFolder id — filters to that registered folder's product attachments (folder path as fallback). Takes precedence over `folder`. */
  folderId?: string;
  /** Product id — filters to that product's attachments (folder path as fallback). Used by synthesized `product:{id}` tree entries. */
  productId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

/** One entry in the Media Library folder tree (Stage 3F display layer). */
export interface MediaFolderTreeItem {
  /** Selection key: MediaFolder.id for registered folders, `product:{productId}` for synthesized product entries, `raw:{path}` otherwise. */
  id: string;
  /** Human-friendly label ("RGB Sunset Projection Lamp", "General Uploads", …). */
  label: string;
  /** The underlying Cloudinary folder path (filter value). */
  folder: string;
  assetCount: number;
  /** Owning product for product folders. */
  productId?: string;
  /** Dropdown grouping hint: PRODUCT entries group under "Products", RAW under "Other Folders". */
  kind?: "PRODUCT" | "RAW";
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
 * Product folders derive from the ProductImage → Product relationship (the source of truth —
 * legacy assets physically stored in the flat `bitoron/products` folder still group under
 * their product), with the physical folder path kept as a fallback for uploads not yet
 * saved onto a product. Also supports filtering by raw folder path, live search, and
 * pagination.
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

    // Conditions are AND-composed so the folder/product filter never
    // collides with the search filter's OR clause.
    const conditions: Prisma.MediaAssetWhereInput[] = [];

    if (input.productId) {
      // Product-folder filter (synthesized `product:{id}` entries): the
      // ProductImage relationship is the source of truth; the physical
      // folder path stays in the union so uploads made into the folder
      // before the product is saved remain visible.
      const registration = await prisma.mediaFolder.findUnique({
        where: { productId: input.productId },
        select: { cloudinaryFolder: true },
      });
      conditions.push({
        OR: [
          { productImages: { some: { productId: input.productId } } },
          { folder: registration?.cloudinaryFolder ?? `bitoron/products/${input.productId}` },
        ],
      });
    } else if (input.folderId) {
      // Registered-folder filter — resolves the registration server-side.
      // Product registrations filter by attachment (folder path as
      // fallback); the client never handles raw paths for these.
      const registered = await prisma.mediaFolder.findUnique({
        where: { id: input.folderId },
        select: { cloudinaryFolder: true, productId: true },
      });
      if (registered?.productId) {
        conditions.push({
          OR: [
            { productImages: { some: { productId: registered.productId } } },
            { folder: registered.cloudinaryFolder },
          ],
        });
      } else {
        conditions.push({ folder: registered?.cloudinaryFolder ?? "__none__" });
      }
    } else if (input.folder) {
      const trimmedFolder = input.folder.trim();
      if (trimmedFolder === "bitoron/products/*") {
        // "All Products" pseudo-view: everything stored under product paths
        // plus every attached asset, wherever it physically lives (images
        // picked from the general library count as product images too).
        conditions.push({
          OR: [
            { folder: { startsWith: "bitoron/products" } },
            { productImages: { some: {} } },
          ],
        });
      } else if (trimmedFolder.endsWith("/*")) {
        conditions.push({ folder: { startsWith: trimmedFolder.slice(0, -2) } });
      } else {
        conditions.push({ folder: trimmedFolder });
      }
    }

    if (input.search) {
      const search = input.search.trim();
      conditions.push({
        OR: [
          { providerId: { contains: search, mode: "insensitive" } },
          { folder: { contains: search, mode: "insensitive" } },
          { publicUrl: { contains: search, mode: "insensitive" } },
          { productImages: { some: { product: { name: { contains: search, mode: "insensitive" } } } } },
        ],
      });
    }

    const where: Prisma.MediaAssetWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const page = Math.max(1, input.page || 1);
    const limit = Math.min(500, Math.max(1, input.limit || 200));
    const skip = (page - 1) * limit;

    const [rawAssets, totalCount, folderGroups, registeredFolders, folderCounts, productImageLinks] = await Promise.all([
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
      prisma.productImage.findMany({
        select: { productId: true, product: { select: { name: true } } },
      }),
    ]);

    // Display layer: product folders are derived from ProductImage
    // attachments (the relationship is the source of truth — legacy assets
    // in the flat `bitoron/products` folder group under their product).
    // Registered MediaFolders supply label/id/path via their productId;
    // attached products without a registration get UI-only entries (no
    // MediaFolder row is ever created). Raw buckets cover non-product media
    // and orphaned draft uploads.
    const FLAT_LABELS: Record<string, string> = {
      "bitoron/media": "General Uploads",
      "bitoron/deposit-proofs": "Deposit Proofs",
    };
    const countByFolder = new Map(folderCounts.map((g) => [g.folder, g._count._all]));

    const attachmentsByProduct = new Map<string, { name: string; count: number }>();
    for (const link of productImageLinks) {
      const existing = attachmentsByProduct.get(link.productId);
      if (existing) {
        existing.count += 1;
      } else {
        attachmentsByProduct.set(link.productId, { name: link.product.name, count: 1 });
      }
    }
    const registeredByProduct = new Map(
      registeredFolders.filter((f) => f.productId).map((f) => [f.productId as string, f]),
    );

    const tree: MediaFolderTreeItem[] = [];

    for (const [productId, { name, count }] of attachmentsByProduct) {
      const registered = registeredByProduct.get(productId);
      tree.push({
        id: registered?.id ?? `product:${productId}`,
        label: registered?.displayName ?? name,
        folder: registered?.cloudinaryFolder ?? `bitoron/products/${productId}`,
        assetCount: count,
        productId,
        kind: "PRODUCT",
      });
    }

    for (const f of registeredFolders) {
      // Registrations whose product currently has no attachments stay
      // listed (folder-count fallback keeps their uploads reachable);
      // registrations without a product owner keep their exact-path entry.
      if (f.productId && attachmentsByProduct.has(f.productId)) continue;
      tree.push({
        id: f.id,
        label: f.displayName,
        folder: f.cloudinaryFolder,
        assetCount: countByFolder.get(f.cloudinaryFolder) ?? 0,
        productId: f.productId ?? undefined,
        kind: f.productId ? "PRODUCT" : "RAW",
      });
    }

    const productOwnedPaths = new Set(tree.filter((t) => t.kind === "PRODUCT").map((t) => t.folder));
    for (const g of folderGroups) {
      const path = g.folder;
      // Skip the flat legacy `bitoron/products` bucket — every asset in it
      // is attached and covered by its product entry — and any path already
      // owned by a product entry (registered path or synthesized bare path).
      if (!path || path === "bitoron/products" || productOwnedPaths.has(path)) continue;
      const base = path.split("/").pop() || path;
      tree.push({
        id: `raw:${path}`,
        label: FLAT_LABELS[path] ?? (path.startsWith("bitoron/products/") ? `Unlinked (${base})` : base),
        folder: path,
        assetCount: countByFolder.get(path) ?? 0,
        kind: "RAW",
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
