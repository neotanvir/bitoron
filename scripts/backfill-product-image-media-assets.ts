import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Links ProductImage rows that already hold a Cloudinary URL directly in
 * `url` (uploaded through the media manager before this link was correctly
 * threaded through, or from any other historical path) to their matching
 * MediaAsset row, by exact `url` == `MediaAsset.publicUrl` match.
 *
 * Purely additive: only ever sets `mediaAssetId` on rows where it's
 * currently null and a single unambiguous MediaAsset match exists. Never
 * deletes anything, never uploads anything, never touches `url` itself —
 * getMediaUrl() already renders these rows correctly today via the `.url`
 * fallback; this only restores the intended relational link so the asset is
 * tracked/managed as MediaAsset going forward.
 *
 * Dry-run by default; pass --apply to actually write.
 */
async function backfillProductImageMediaAssets() {
  const apply = process.argv.includes("--apply");

  const candidates = await prisma.productImage.findMany({
    where: { mediaAssetId: null, url: { startsWith: "http" } },
    select: {
      id: true,
      url: true,
      productId: true,
      product: { select: { slug: true, name: true } },
    },
  });

  console.log(`Found ${candidates.length} ProductImage row(s) with an http(s) url and no mediaAssetId.\n`);

  if (candidates.length === 0) {
    console.log("Nothing to do.");
    return;
  }

  const assets = await prisma.mediaAsset.findMany({
    select: { id: true, publicUrl: true },
  });
  const assetByUrl = new Map(assets.map((a) => [a.publicUrl, a.id]));

  const matched: { productImageId: string; mediaAssetId: string; url: string; product: string }[] = [];
  const unmatched: { productImageId: string; url: string; product: string }[] = [];

  for (const img of candidates) {
    const mediaAssetId = assetByUrl.get(img.url);
    const productLabel = `${img.product.slug} ("${img.product.name}")`;
    if (mediaAssetId) {
      matched.push({ productImageId: img.id, mediaAssetId, url: img.url, product: productLabel });
    } else {
      unmatched.push({ productImageId: img.id, url: img.url, product: productLabel });
    }
  }

  console.log(`Matched to an existing MediaAsset: ${matched.length}`);
  for (const m of matched) {
    console.log(` - ${m.productImageId}  product=${m.product}  -> mediaAsset=${m.mediaAssetId}`);
  }

  if (unmatched.length > 0) {
    console.log(`\nNo matching MediaAsset found (left untouched): ${unmatched.length}`);
    for (const u of unmatched) {
      console.log(` - ${u.productImageId}  product=${u.product}  url=${u.url}`);
    }
  }

  if (matched.length === 0) {
    console.log("\nNothing to link.");
    return;
  }

  if (!apply) {
    console.log(`\nDry run only — rerun with --apply to link these ${matched.length} row(s).`);
    return;
  }

  let updated = 0;
  for (const m of matched) {
    await prisma.productImage.update({
      where: { id: m.productImageId },
      data: { mediaAssetId: m.mediaAssetId },
    });
    updated += 1;
  }

  console.log(`\nLinked ${updated} ProductImage row(s) to their MediaAsset.`);
}

backfillProductImageMediaAssets()
  .catch((error) => {
    console.error("\nFAILED:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
