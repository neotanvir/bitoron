import { PrismaClient } from "@prisma/client";
import { v2 as cloudinary } from "cloudinary";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Standalone script — duplicates the upload+MediaAsset-create logic of
// `uploadMedia()` (src/lib/media/service.ts) rather than importing it,
// because that module chain is guarded with `import "server-only"`, which
// hard-throws outside the Next.js webpack build (i.e. under plain tsx).
// Keep this in sync with `uploadMedia()`/`CloudinaryProvider` if either
// changes.
async function uploadToCloudinary(buffer: Buffer, mimeType: string, folder: string) {
  const result = await cloudinary.uploader.upload(`data:${mimeType};base64,${buffer.toString("base64")}`, {
    folder,
    resource_type: "image",
  });
  return result;
}

const PUBLIC_DIR = path.join(process.cwd(), "public");
const CONCURRENCY = 5;

const MIME_BY_EXT: Record<string, string> = {
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/**
 * Migrates ProductImage rows still pointing at local files under
 * `public/products` (or `public/uploads`) to Cloudinary: uploads each file,
 * creates a MediaAsset row (via the same `uploadMedia()` the app's own media
 * manager uses), and points the ProductImage at it — never touching
 * `position`, so gallery order and the primary image (position 0) are
 * untouched. Only `url`/`mediaAssetId` change.
 *
 * Idempotent and resumable: only selects rows with `mediaAssetId: null`, so a
 * rerun after a partial run (or after transient failures) only retries what's
 * left. Identical source paths referenced by more than one row are uploaded
 * once per run and reused (in-run cache) to avoid duplicate Cloudinary
 * assets. Does NOT delete any local file — that's a separate, later step
 * once this migration is verified.
 *
 * Dry-run by default (lists what would be migrated, uploads nothing, writes
 * nothing). Pass --apply to actually upload to Cloudinary and update the DB.
 */
async function main() {
  const apply = process.argv.includes("--apply");
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : undefined;

  const candidates = await prisma.productImage.findMany({
    where: {
      mediaAssetId: null,
      OR: [{ url: { startsWith: "/products/" } }, { url: { startsWith: "/uploads/" } }],
    },
    select: {
      id: true,
      url: true,
      position: true,
      productId: true,
      product: { select: { slug: true, name: true } },
    },
    orderBy: [{ productId: "asc" }, { position: "asc" }],
  });

  console.log(`Found ${candidates.length} ProductImage row(s) with a local url and no mediaAssetId.\n`);

  if (candidates.length === 0) {
    console.log("Nothing to migrate.");
    return;
  }

  const missing = candidates.filter((img) => !existsSync(path.join(PUBLIC_DIR, img.url.replace(/^\//, ""))));
  let toMigrate = candidates.filter((img) => existsSync(path.join(PUBLIC_DIR, img.url.replace(/^\//, ""))));
  if (limit !== undefined) {
    toMigrate = toMigrate.slice(0, limit);
    console.log(`--limit=${limit} — restricting this run to the first ${toMigrate.length} row(s).`);
  }

  console.log(`Ready to migrate: ${toMigrate.length}`);
  console.log(`Missing on disk (skipped):  ${missing.length}`);
  for (const img of missing) {
    console.log(` - MISSING  ${img.id}  product=${img.product.slug}  url=${img.url}`);
  }

  if (!apply) {
    console.log(`\nDry run only — rerun with --apply to upload these ${toMigrate.length} file(s) to Cloudinary.`);
    return;
  }

  const migrated: { id: string; product: string; from: string; to: string }[] = [];
  const failed: { id: string; product: string; url: string; error: string }[] = [];

  // In-run cache: identical source path uploaded once, reused for any other
  // row pointing at the exact same local file.
  const uploadedBySourcePath = new Map<string, { mediaAssetId: string; url: string }>();

  async function migrateOne(img: (typeof toMigrate)[number]) {
    try {
      let uploaded = uploadedBySourcePath.get(img.url);
      if (!uploaded) {
        const filePath = path.join(PUBLIC_DIR, img.url.replace(/^\//, ""));
        const buffer = await readFile(filePath);
        const ext = path.extname(filePath).toLowerCase();
        const mimeType = MIME_BY_EXT[ext] ?? "application/octet-stream";
        const folder = "bitoron/products";
        const result = await uploadToCloudinary(buffer, mimeType, folder);

        const asset = await prisma.mediaAsset.create({
          data: {
            provider: "CLOUDINARY",
            providerId: result.public_id,
            originalUrl: result.secure_url,
            publicUrl: result.secure_url,
            mimeType,
            width: result.width ?? undefined,
            height: result.height ?? undefined,
            bytes: result.bytes ?? undefined,
            folder,
          },
        });

        uploaded = { mediaAssetId: asset.id, url: result.secure_url };
        uploadedBySourcePath.set(img.url, uploaded);
      }

      await prisma.productImage.update({
        where: { id: img.id },
        data: { mediaAssetId: uploaded.mediaAssetId, url: uploaded.url },
      });

      migrated.push({ id: img.id, product: img.product.slug, from: img.url, to: uploaded.url });
      console.log(` OK   ${img.product.slug}  ${img.url} -> ${uploaded.url}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failed.push({ id: img.id, product: img.product.slug, url: img.url, error: message });
      console.log(` FAIL ${img.product.slug}  ${img.url}  (${message})`);
    }
  }

  // Simple fixed-size concurrency pool — 408 sequential Cloudinary round
  // trips would be slow, but unbounded parallelism risks rate limits.
  let cursor = 0;
  async function worker() {
    while (cursor < toMigrate.length) {
      const img = toMigrate[cursor];
      cursor += 1;
      await migrateOne(img);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  console.log("\n=== Migration report ===");
  console.log(`Migrated: ${migrated.length}`);
  console.log(`Failed:   ${failed.length}`);
  console.log(`Skipped (already had mediaAssetId, not selected): see audit script for count`);
  console.log(`Missing on disk: ${missing.length}`);

  if (failed.length > 0) {
    console.log("\n--- Failed rows (rerun this script to retry) ---");
    for (const f of failed) {
      console.log(` - ${f.id}  product=${f.product}  url=${f.url}  error=${f.error}`);
    }
  }
}

main()
  .catch((error) => {
    console.error("\nFAILED:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
