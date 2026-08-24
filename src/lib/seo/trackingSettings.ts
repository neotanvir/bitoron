import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

export const SEO_TRACKING_SETTING_KEY = "site_seo_tracking_config";

export interface SeoAndTrackingConfig {
  // SEO Essentials
  siteTitle: string;
  metaDescription: string;
  metaKeywords: string;
  canonicalUrl: string;
  robotsIndexing: "index_follow" | "noindex_nofollow";

  // Open Graph (Social Sharing)
  ogTitle: string;
  ogDescription: string;
  ogImage: string;

  // Twitter / X
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;

  // Search/Webmaster Verification (Structured tokens only)
  googleSearchConsoleVerification: string; // Token value e.g. "abc123xyz"
  bingWebmasterVerification: string;       // Token value e.g. "1234567890ABCDEF"
  customVerificationName: string;          // Meta tag name e.g. "yandex-verification"
  customVerificationContent: string;       // Meta tag content token e.g. "1234567890"

  // Analytics
  googleAnalyticsId: string; // e.g. "G-XXXXXXXXXX"
  googleTagManagerId: string; // e.g. "GTM-XXXXXXX"

  // Advertising / Pixels
  metaPixelId: string;                // e.g. "1234567890"
  googleAdsConversionId: string;      // e.g. "AW-123456789"
  googleAdsConversionLabel: string;   // e.g. "abc_123"
  tikTokPixelId: string;              // e.g. "C1234567890"
}

export const DEFAULT_SEO_TRACKING_CONFIG: SeoAndTrackingConfig = {
  siteTitle: "Bitoron.bd | Grow, Sell & Earn Without Inventory",
  metaDescription:
    "Start your online reselling business with Bitoron.bd. Thousands of products, fast delivery, high profit, and 100% trusted support across Bangladesh.",
  metaKeywords: "reseller, ecommerce, bangladesh, online shop, bitoron",
  canonicalUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://bitoron.bd",
  robotsIndexing: "index_follow",

  ogTitle: "",
  ogDescription: "",
  ogImage: "",

  twitterTitle: "",
  twitterDescription: "",
  twitterImage: "",

  googleSearchConsoleVerification: "",
  bingWebmasterVerification: "",
  customVerificationName: "",
  customVerificationContent: "",

  googleAnalyticsId: "",
  googleTagManagerId: "",

  metaPixelId: "",
  googleAdsConversionId: "",
  googleAdsConversionLabel: "",
  tikTokPixelId: "",
};

const repository = new PrismaSystemSettingRepository();

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null;
}

function cleanString(val: unknown, fallback: string): string {
  return typeof val === "string" ? val.trim() : fallback;
}

/**
 * Reads admin-managed SEO and tracking settings from SystemSetting.
 * Falls back to default site metadata for any missing or unconfigured field.
 */
export async function getSeoAndTrackingConfig(): Promise<SeoAndTrackingConfig> {
  const setting = await repository.findByKey(SEO_TRACKING_SETTING_KEY);
  const stored = isObject(setting?.value) ? setting.value : {};

  return {
    siteTitle: cleanString(stored.siteTitle, DEFAULT_SEO_TRACKING_CONFIG.siteTitle),
    metaDescription: cleanString(stored.metaDescription, DEFAULT_SEO_TRACKING_CONFIG.metaDescription),
    metaKeywords: cleanString(stored.metaKeywords, DEFAULT_SEO_TRACKING_CONFIG.metaKeywords),
    canonicalUrl: cleanString(stored.canonicalUrl, DEFAULT_SEO_TRACKING_CONFIG.canonicalUrl),
    robotsIndexing:
      stored.robotsIndexing === "noindex_nofollow" ? "noindex_nofollow" : DEFAULT_SEO_TRACKING_CONFIG.robotsIndexing,

    ogTitle: cleanString(stored.ogTitle, DEFAULT_SEO_TRACKING_CONFIG.ogTitle),
    ogDescription: cleanString(stored.ogDescription, DEFAULT_SEO_TRACKING_CONFIG.ogDescription),
    ogImage: cleanString(stored.ogImage, DEFAULT_SEO_TRACKING_CONFIG.ogImage),

    twitterTitle: cleanString(stored.twitterTitle, DEFAULT_SEO_TRACKING_CONFIG.twitterTitle),
    twitterDescription: cleanString(stored.twitterDescription, DEFAULT_SEO_TRACKING_CONFIG.twitterDescription),
    twitterImage: cleanString(stored.twitterImage, DEFAULT_SEO_TRACKING_CONFIG.twitterImage),

    googleSearchConsoleVerification: cleanString(
      stored.googleSearchConsoleVerification,
      DEFAULT_SEO_TRACKING_CONFIG.googleSearchConsoleVerification,
    ),
    bingWebmasterVerification: cleanString(
      stored.bingWebmasterVerification,
      DEFAULT_SEO_TRACKING_CONFIG.bingWebmasterVerification,
    ),
    customVerificationName: cleanString(
      stored.customVerificationName,
      DEFAULT_SEO_TRACKING_CONFIG.customVerificationName,
    ),
    customVerificationContent: cleanString(
      stored.customVerificationContent,
      DEFAULT_SEO_TRACKING_CONFIG.customVerificationContent,
    ),

    googleAnalyticsId: cleanString(stored.googleAnalyticsId, DEFAULT_SEO_TRACKING_CONFIG.googleAnalyticsId),
    googleTagManagerId: cleanString(stored.googleTagManagerId, DEFAULT_SEO_TRACKING_CONFIG.googleTagManagerId),

    metaPixelId: cleanString(stored.metaPixelId, DEFAULT_SEO_TRACKING_CONFIG.metaPixelId),
    googleAdsConversionId: cleanString(
      stored.googleAdsConversionId,
      DEFAULT_SEO_TRACKING_CONFIG.googleAdsConversionId,
    ),
    googleAdsConversionLabel: cleanString(
      stored.googleAdsConversionLabel,
      DEFAULT_SEO_TRACKING_CONFIG.googleAdsConversionLabel,
    ),
    tikTokPixelId: cleanString(stored.tikTokPixelId, DEFAULT_SEO_TRACKING_CONFIG.tikTokPixelId),
  };
}

/** Same as `getSeoAndTrackingConfig`, plus last-updated timestamp for admin settings UI. */
export async function getSeoAndTrackingConfigWithMeta(): Promise<{
  config: SeoAndTrackingConfig;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(SEO_TRACKING_SETTING_KEY);
  const config = await getSeoAndTrackingConfig();
  return {
    config,
    updatedAt: setting?.updatedAt ?? null,
  };
}

/** Persists admin-configured SEO and tracking settings. */
export async function setSeoAndTrackingConfig(config: SeoAndTrackingConfig): Promise<SeoAndTrackingConfig> {
  await repository.setSetting(SEO_TRACKING_SETTING_KEY, config);
  return getSeoAndTrackingConfig();
}
