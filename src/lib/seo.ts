import type { Metadata } from "next";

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
}

/**
 * Builds a full OpenGraph + Twitter Card + canonical Metadata object from a
 * page's own title/description, so every route gets consistent share-preview
 * metadata without re-declaring the same OG/Twitter shape. Used by the root
 * layout for the site-wide defaults; safe for any future page to reuse.
 */
export function buildMetadata(options: BuildMetadataOptions = {}): Metadata {
  const title = options.title ?? DEFAULT_TITLE;
  const description = options.description ?? DEFAULT_DESCRIPTION;
  const path = options.path ?? "/";
  const images = options.image ? [{ url: options.image }] : undefined;

  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      title,
      description,
      url: path,
      siteName: SITE_NAME,
      type: "website",
      locale: "en_US",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: options.image ? [options.image] : undefined,
    },
  };
}

/**
 * Root-layout-only metadata: everything buildMetadata() gives a page, plus
 * the site-wide foundation (metadataBase, default robots).
 *
 * Deliberately no `title.template` here: every existing route already sets
 * its own full title string with the "| Bitoron.bd" suffix baked in (e.g.
 * "Contact Us | Bitoron.bd"). Next.js wraps a child's plain-string title in
 * the nearest ancestor's template even when it already contains the same
 * suffix, so adding one here would render every page as
 * "Contact Us | Bitoron.bd | Bitoron.bd" instead of fixing anything. `default`
 * still covers any future route that provides no title of its own. A real
 * template can be introduced once existing pages are migrated to short,
 * un-suffixed titles — that's a separate, larger change than this task's
 * scope (layout.tsx + seo.ts + opengraph-image.tsx + robots.ts only).
 */
export function rootMetadata(): Metadata {
  return {
    ...buildMetadata(),
    metadataBase: new URL(SITE_URL),
    robots: {
      index: true,
      follow: true,
    },
  };
}
