/**
 * Bitoron PWA icon generator — derives the static PWA/favicon/Apple-touch
 * assets from the ADMIN-CONFIGURED site logo (SystemSetting
 * `site_identity_info.logoUrl`).
 *
 * Branding rule: the configured logo URL is the authoritative brand source
 * (NOT the ShoppingBag fallback emblem). This script is committed so the
 * assets can be regenerated whenever an admin changes the logo:
 *
 *   npx tsx scripts/generate-pwa-icons.ts --url "<logoUrl>"
 *
 * Rendering rules:
 *   - White (#ffffff) background — matches the manifest background_color and
 *     the logo's own JPEG canvas; the logo is COMPOSITED with `contain` fit,
 *     so its aspect ratio is never distorted.
 *   - Standard icons: logo within the central 80% (10% padding).
 *   - Maskable icons: logo within the central 44% (28% padding) — safely
 *     inside the maskable safe-zone circle.
 *   - Upscaling uses Lanczos3: the current production master is small
 *     (~88px), but launcher surfaces render icons at <=96px, i.e. at or
 *     below the master's native resolution, so real-world fidelity is
 *     preserved. Upload a >=512px logo master and re-run for crisper
 *     high-DPI icons.
 *   - The Service Worker never fetches the admin logo URL — only these
 *     static files are referenced by the manifest.
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2);
const urlIndex = args.indexOf("--url");
const rawUrl = urlIndex > -1 ? args[urlIndex + 1] : undefined;
if (!rawUrl) {
  throw new Error('Usage: npx tsx scripts/generate-pwa-icons.ts --url "<logoUrl>"');
}
const logoUrl: string = rawUrl;

const BACKGROUND = "#ffffff";

async function renderIcon(
  logo: Buffer,
  logoMeta: { width: number; height: number },
  size: number,
  paddingRatio: number,
  file: string,
): Promise<void> {
  // Content box the logo must fit into, preserving aspect ratio.
  const box = Math.round(size * (1 - 2 * paddingRatio));
  // Scale the logo so its LARGER dimension fits the box (contain).
  const scale = box / Math.max(logoMeta.width, logoMeta.height);
  const targetW = Math.max(1, Math.round(logoMeta.width * scale));
  const targetH = Math.max(1, Math.round(logoMeta.height * scale));

  const resized = await sharp(logo)
    .resize(targetW, targetH, { fit: "contain", background: BACKGROUND, kernel: "lanczos3" })
    .toBuffer();

  const left = Math.round((size - targetW) / 2);
  const top = Math.round((size - targetH) / 2);

  await sharp({
    create: { width: size, height: size, channels: 4, background: BACKGROUND },
  })
    .composite([{ input: resized, left, top }])
    .png()
    .toFile(file);

  const meta = await sharp(file).metadata();
  console.log(`${file}: ${meta.width}x${meta.height} (logo content ${targetW}x${targetH})`);
}

async function main() {
  console.log(`Fetching logo master: ${logoUrl}`);
  const response = await fetch(logoUrl);
  if (!response.ok) throw new Error(`Logo fetch failed: ${response.status}`);
  const logo = Buffer.from(await response.arrayBuffer());
  const meta = await sharp(logo).metadata();
  if (!meta.width || !meta.height) throw new Error("Could not read logo dimensions");
  console.log(`Master: ${meta.width}x${meta.height} ${meta.format}`);

  mkdirSync("public/icons", { recursive: true });

  await renderIcon(logo, meta, 512, 0.1, "public/icons/icon-512.png");
  await renderIcon(logo, meta, 192, 0.1, "public/icons/icon-192.png");
  await renderIcon(logo, meta, 512, 0.28, "public/icons/icon-512-maskable.png");
  await renderIcon(logo, meta, 192, 0.28, "public/icons/icon-192-maskable.png");
  await renderIcon(logo, meta, 180, 0.1, "src/app/apple-icon.png");
  await renderIcon(logo, meta, 48, 0.04, "src/app/icon.png");

  console.log("Done. Manifest filenames unchanged; favicon served via src/app/icon.png.");
}

main().catch((error) => {
  console.error("Icon generation failed:", error);
  process.exit(1);
});
