import type { Metadata } from "next";
import type { SeoAndTrackingConfig } from "./seo/trackingSettings";

/** Single source for the site's public origin — every route reads this instead of re-declaring its own fallback. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bitoron.bd";

export const SITE_NAME = "Bitoron.bd";

const DEFAULT_TITLE = "Bitoron.bd | Grow, Sell & Earn Without Inventory";
const DEFAULT_DESCRIPTION =
  "Start your online reselling business with Bitoron.bd. Thousands of products, fast delivery, high profit, and 100% trusted support across Bangladesh.";

interface BuildMetadataOptions {
  title?: string;
  description?: string;
  /** Relative path this metadata belongs to, e.g. "/contact". Defaults to the homepage. */
  path?: string;
  /** Absolute or metadataBase-relative OG/Twitter image override. Omit to use the site-wide opengraph-image.tsx default. */
  image?: string;
  config?: SeoAndTrackingConfig;
}

/**
 * Builds a full OpenGraph + Twitter Card + canonical Metadata object from a
 * page's own title/description or dynamic admin SEO settings, ensuring every route
 * gets consistent share-preview metadata.
 */
export function buildMetadata(options: BuildMetadataOptions = {}): Metadata {
  const cfg = options.config;

  const title = options.title ?? (cfg?.siteTitle || DEFAULT_TITLE);
  const description = options.description ?? (cfg?.metaDescription || DEFAULT_DESCRIPTION);
  const path = options.path ?? "/";
  const canonicalUrl = cfg?.canonicalUrl || path;

  const ogTitle = cfg?.ogTitle || title;
  const ogDescription = cfg?.ogDescription || description;
  const ogImage = options.image || cfg?.ogImage;
  const ogImages = ogImage ? [{ url: ogImage }] : undefined;

  const twitterTitle = cfg?.twitterTitle || title;
  const twitterDescription = cfg?.twitterDescription || description;
  const twitterImage = options.image || cfg?.twitterImage || ogImage;

  const keywords = cfg?.metaKeywords ? cfg.metaKeywords.split(",").map((k) => k.trim()).filter(Boolean) : undefined;

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url: path,
      siteName: SITE_NAME,
      type: "website",
      locale: "en_US",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: twitterTitle,
      description: twitterDescription,
      images: twitterImage ? [twitterImage] : undefined,
    },
  };
}

/**
 * Root-layout-only metadata generator: maps dynamic admin SEO settings & webmaster verification tokens
 * strictly via Next.js Metadata API head rendering (never client-side <Script> or HTML strings).
 */
export function rootMetadata(config?: SeoAndTrackingConfig): Metadata {
  const isNoIndex = config?.robotsIndexing === "noindex_nofollow";

  const verification: Metadata["verification"] = {};
  const otherVerification: Record<string, string> = {};

  // Google Search Console verification token e.g. "abc123xyz" -> renders <meta name="google-site-verification" content="abc123xyz">
  if (config?.googleSearchConsoleVerification) {
    verification.google = config.googleSearchConsoleVerification;
  }

  // Bing Webmaster verification token e.g. "1234567890ABCDEF" -> renders <meta name="msvalidate.01" content="1234567890ABCDEF">
  if (config?.bingWebmasterVerification) {
    otherVerification["msvalidate.01"] = config.bingWebmasterVerification;
  }

  // Structured custom verification meta tag e.g. name="yandex-verification", content="token"
  if (config?.customVerificationName && config?.customVerificationContent) {
    otherVerification[config.customVerificationName] = config.customVerificationContent;
  }

  if (Object.keys(otherVerification).length > 0) {
    verification.other = otherVerification;
  }

  const baseOrigin = config?.canonicalUrl || SITE_URL;

  return {
    ...buildMetadata({ config }),
    metadataBase: new URL(baseOrigin.startsWith("http") ? baseOrigin : `https://${baseOrigin}`),
    robots: {
      index: !isNoIndex,
      follow: !isNoIndex,
    },
    verification: Object.keys(verification).length > 0 ? verification : undefined,
  };
}
