import { PrismaClient } from "@prisma/client";
import { existsSync } from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

const PUBLIC_DIR = path.join(process.cwd(), "public");

/**
 * Read-only audit for the local → Cloudinary product image migration.
 * Reports every ProductImage row pointing at a local `/products/*` or
 * `/uploads/*` path, cross-referenced against the actual files under
 * `public/`, split into: already-migrated (has mediaAssetId), used-local
 * (needs migration), and missing-on-disk (row references a file that no
 * longer exists). Also reports orphaned files on disk with no matching row.
 */
async function main() {
  const allImages = await prisma.productImage.findMany({
    select: {
      id: true,
      url: true,
      mediaAssetId: true,
      position: true,
      productId: true,
      product: { select: { slug: true, name: true } },
    },
    orderBy: [{ productId: "asc" }, { position: "asc" }],
  });

  const total = allImages.length;
  const alreadyMigrated = allImages.filter((i) => i.mediaAssetId !== null);
  const localCandidates = allImages.filter(
    (i) => i.mediaAssetId === null && (i.url.startsWith("/products/") || i.url.startsWith("/uploads/")),
  );
  const otherUnmigrated = allImages.filter(
    (i) => i.mediaAssetId === null && !i.url.startsWith("/products/") && !i.url.startsWith("/uploads/"),
  );

  const missingOnDisk: typeof localCandidates = [];
  const presentOnDisk: typeof localCandidates = [];
  for (const img of localCandidates) {
    const filePath = path.join(PUBLIC_DIR, img.url.replace(/^\//, ""));
    if (existsSync(filePath)) {
      presentOnDisk.push(img);
    } else {
      missingOnDisk.push(img);
    }
  }

  console.log("=== ProductImage audit ===");
  console.log(`Total ProductImage rows:        ${total}`);
  console.log(`Already migrated (mediaAssetId): ${alreadyMigrated.length}`);
  console.log(`Local /products or /uploads:     ${localCandidates.length}`);
  console.log(`  - present on disk (to migrate): ${presentOnDisk.length}`);
  console.log(`  - missing on disk (broken):     ${missingOnDisk.length}`);
  console.log(`Other unmigrated (non-local url): ${otherUnmigrated.length}`);

  if (missingOnDisk.length > 0) {
    console.log("\n--- Missing on disk ---");
    for (const img of missingOnDisk) {
      console.log(` - ${img.id}  product=${img.product.slug} ("${img.product.name}")  url=${img.url}`);
    }
  }

  if (otherUnmigrated.length > 0) {
    console.log("\n--- Other unmigrated (non-local, review manually) ---");
    for (const img of otherUnmigrated) {
      console.log(` - ${img.id}  product=${img.product.slug} ("${img.product.name}")  url=${img.url}`);
    }
  }

  // Orphaned files: on disk but not referenced by any ProductImage row at all.
  const referencedFiles = new Set(
    allImages.filter((i) => i.url.startsWith("/products/")).map((i) => i.url.replace(/^\/products\//, "")),
  );
  const fs = await import("node:fs/promises");
  const diskFiles = await fs.readdir(path.join(PUBLIC_DIR, "products")).catch(() => [] as string[]);
  const orphanedFiles = diskFiles.filter((f) => !referencedFiles.has(f));

  console.log(`\nFiles in public/products:        ${diskFiles.length}`);
  console.log(`Orphaned (no ProductImage row):  ${orphanedFiles.length}`);
  if (orphanedFiles.length > 0 && orphanedFiles.length <= 50) {
    for (const f of orphanedFiles) console.log(` - ${f}`);
  }

  console.log("\n=== Summary ===");
  console.log(`Ready to migrate: ${presentOnDisk.length}`);
  console.log(`Needs manual review (missing file): ${missingOnDisk.length}`);
  console.log(`Needs manual review (non-local url): ${otherUnmigrated.length}`);
}

main()
  .catch((error) => {
    console.error("FAILED:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
