import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const LEGACY_URL_PATTERN = "/uploads/media/";

/**
 * Removes ProductImage rows left over from a pre-Cloudinary local-upload
 * mechanism that no longer exists in this codebase (no route serves
 * `/uploads/media/*`, no local media provider is implemented). Those rows
 * have no mediaAssetId and point at dead URLs, so the storefront renders a
 * broken image. Deleting them lets `getMediaUrl()` fall back to the existing
 * SVG placeholder instead. Products with a working Cloudinary/MediaAsset
 * image or no ProductImage rows at all are untouched.
 *
 * Dry-run by default; pass --apply to actually delete.
 */
async function fixLegacyProductImages() {
  const apply = process.argv.includes("--apply");

  const legacyImages = await prisma.productImage.findMany({
    where: {
      url: { startsWith: LEGACY_URL_PATTERN },
      mediaAssetId: null,
    },
    select: {
      id: true,
      url: true,
      productId: true,
      product: { select: { slug: true, name: true } },
    },
    orderBy: { productId: "asc" },
  });

  console.log(`Found ${legacyImages.length} legacy ProductImage row(s) matching "${LEGACY_URL_PATTERN}*":\n`);
  for (const img of legacyImages) {
    console.log(` - ${img.id}  product=${img.product.slug} ("${img.product.name}")  url=${img.url}`);
  }

  if (legacyImages.length === 0) {
    console.log("\nNothing to do.");
    return;
  }

  if (!apply) {
    console.log(`\nDry run only — rerun with --apply to delete these ${legacyImages.length} row(s).`);
    return;
  }

  const result = await prisma.productImage.deleteMany({
    where: { id: { in: legacyImages.map((img) => img.id) } },
  });

  console.log(`\nDeleted ${result.count} legacy ProductImage row(s).`);
}

fixLegacyProductImages()
  .catch((error) => {
    console.error("\nFAILED:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
