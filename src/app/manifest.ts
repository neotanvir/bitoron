import type { MetadataRoute } from "next";
import { SITE_NAME } from "@/lib/seo";
import { DEFAULT_THEME_CONFIG, getThemeConfig } from "@/lib/theme/themeSettings";

/**
 * Web App Manifest, served by Next at `/manifest.webmanifest`.
 *
 * PWA Phase 2A: manifest + metadata foundation. No service worker, no
 * caching, no install prompt — see PWA_IMPLEMENTATION_PLAN.md.
 *
 * PWA Phase 2B: real icon assets under `/icons`. They are a deterministic
 * derivation of the EXISTING brand emblem from
 * `src/components/layout/Logo.tsx` — the primary-600 (#E87916) badge with
 * the white lucide ShoppingBag glyph, rendered from the icon's own path
 * data. No new logo was invented and the Next.js scaffold favicon was
 * removed, not upscaled. Maskable variants keep the glyph well inside the
 * safe zone with generous padding.
 */
export const dynamic = "force-dynamic";

/** Static icon set derived once from the brand emblem (see header comment). */
const MANIFEST_ICONS: MetadataRoute.Manifest["icons"] = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
  { src: "/icons/icon-192-maskable.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
  { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  // Colours follow the admin-configured theme, falling back to the shipped
  // defaults. `getThemeConfig` already normalises every individual value, but
  // it throws if SystemSetting is unreachable — the manifest must never 500
  // because the database is briefly down, so the whole read is guarded.
  let theme = DEFAULT_THEME_CONFIG;
  try {
    theme = await getThemeConfig();
  } catch {
    // Keep the shipped defaults; a manifest with slightly stale brand colours
    // is far better than a failed manifest request.
  }

  return {
    // Name and description are intentionally taken from the stable source
    // constants rather than the DB-backed SEO settings: an installed PWA's
    // name is baked in at install time, so it should not drift when an admin
    // edits an SEO field. Colours are cosmetic and safe to track live.
    name: "Bitoron.bd — Grow, Sell & Earn Without Inventory",
    short_name: SITE_NAME,
    description:
      "Start your online reselling business with Bitoron.bd. Thousands of products, fast delivery, high profit, and 100% trusted support across Bangladesh.",
    // `source=pwa` lets analytics separate installed-app launches from normal
    // web visits. The homepage sets its own canonical, so SEO is unaffected.
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    // `orientation` is deliberately omitted (equivalent to "any"). Locking a
    // storefront to portrait would fight shoppers rotating to view product
    // photography and admins using wide data tables.
    theme_color: theme.primaryColor,
    background_color: "#ffffff",
    categories: ["shopping", "business"],
    lang: "en",
    dir: "ltr",
    icons: MANIFEST_ICONS,
  };
}
