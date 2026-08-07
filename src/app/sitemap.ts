import type { MetadataRoute } from "next";
import { catalogService } from "@/lib/services/catalogService";

const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bitoron.bd";

const STATIC_ROUTES = [
  "",
  "/about",
  "/blog",
  "/contact",
  "/pricing",
  "/privacy",
  "/terms",
  "/become-a-reseller",
  "/products",
  "/categories",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, productPage] = await Promise.all([
    catalogService.getAllCategories(),
    catalogService.queryProducts({
      status: "ACTIVE",
      pagination: { page: 1, pageSize: 1000 },
    }),
  ]);

  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((path) => ({
    url: `${SITE_ORIGIN}${path}`,
    lastModified: new Date(),
  }));

  const categoryEntries: MetadataRoute.Sitemap = categories.map((category) => ({
    url: `${SITE_ORIGIN}/categories/${category.slug}`,
    lastModified: category.updatedAt,
  }));

  const productEntries: MetadataRoute.Sitemap = productPage.items.map((product) => ({
    url: `${SITE_ORIGIN}/products/${product.slug}`,
    lastModified: product.updatedAt,
  }));

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
