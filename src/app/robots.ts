import type { MetadataRoute } from "next";

const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bitoron.bd";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api", "/cart", "/checkout", "/reseller"],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
