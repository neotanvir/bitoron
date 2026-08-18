import type { Prisma } from "@prisma/client";

/**
 * Product media-folder composition + registration (Stage 3F).
 *
 * Rules (locked by approval):
 * - The Cloudinary path is ID-first: `bitoron/products/{productId}` or
 *   `bitoron/products/{productId}-{readable-name}`.
 * - No duplicated slug names: when the product's id already IS its name-slug
 *   (seeded slug-style ids like `usb-desk-fan-pro`), the bare id path is used
 *   instead of `id-id` duplication.
 * - A registration, once written, is NEVER rewritten — product renames only
 *   update `displayName`, never `cloudinaryFolder`.
 * - If assets already sit in the bare `bitoron/products/{productId}` folder
 *   (e.g. draft uploads made before the product row existed), the
 *   registration adopts that path so the product's images stay together.
 */

type DbClient = Prisma.TransactionClient | typeof import("@/lib/prisma").prisma;

export function slugifyFolderName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function composeProductCloudinaryFolder(
  productId: string,
  productName: string,
  hasBareFolderAssets: boolean,
): string {
  const bare = `bitoron/products/${productId}`;
  if (hasBareFolderAssets) return bare;
  const slug = slugifyFolderName(productName);
  // No readable suffix when empty or when the id already equals the slug.
  if (!slug || slug === productId) return bare;
  return `${bare}-${slug}`;
}

/**
 * Resolves (or lazily creates) the product's MediaFolder registration and
 * returns its immutable cloudinaryFolder. Existing registrations are returned
 * verbatim — this function never rewrites a path.
 */
export async function ensureProductMediaFolder(
  db: DbClient,
  productId: string,
  productName: string,
): Promise<string> {
  const existing = await db.mediaFolder.findUnique({
    where: { productId },
    select: { cloudinaryFolder: true },
  });
  if (existing) return existing.cloudinaryFolder;

  const bareFolder = `bitoron/products/${productId}`;
  const bareCount = await db.mediaAsset.count({ where: { folder: bareFolder } });
  const cloudinaryFolder = composeProductCloudinaryFolder(productId, productName, bareCount > 0);

  try {
    await db.mediaFolder.create({
      data: {
        type: "PRODUCT",
        productId,
        displayName: productName,
        cloudinaryFolder,
      },
    });
  } catch (error) {
    // Lost a create race (unique productId) — the winner's path wins.
    const winner = await db.mediaFolder.findUnique({
      where: { productId },
      select: { cloudinaryFolder: true },
    });
    if (winner) return winner.cloudinaryFolder;
    throw error;
  }
  return cloudinaryFolder;
}
