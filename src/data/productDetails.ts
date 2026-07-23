import { allProducts, categoryOptions } from "@/data/products";
import { catalogProductById } from "@/data/catalog";
import { reviewsForProduct } from "@/data/catalog/reviews";
import { reviewerNameFor } from "@/data/catalog/reviewers";
import { getContent } from "@/data/productDetailContent";
import type {
  GalleryImage,
  ProductDetail,
  ProductReview,
  Specification,
} from "@/lib/productDetail";
import type { Product } from "@/lib/types";

/**
 * Detail-page projection of the shared demo catalog. Long-form copy, spec
 * rows, gallery images, and reviews all originate from the seeds in
 * `src/data/catalog/`.
 */

/** Fixed reference date so review dates render identically on server and client. */
const NOW = new Date("2026-07-20T10:00:00Z").getTime();
const DAY = 86_400_000;

/** Resolves a category slug to its human label, reusing the listing's derived options. */
export function formatCategoryLabel(slug: string): string {
  return categoryOptions.find((option) => option.id === slug)?.label ?? slug;
}

function formatReviewDate(daysAgo: number): string {
  return new Date(NOW - daysAgo * DAY).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function buildGallery(product: Product): GalleryImage[] {
  return product.images.map((src, index) => ({
    id: `${product.id}-img-${index + 1}`,
    src,
    alt: `${product.name} — view ${index + 1}`,
    tone: product.tone,
  }));
}

/**
 * Generic spec rows derived from fields every product already has, appended
 * after the seed's product-specific rows so each table is both detailed and
 * complete.
 */
function buildBaseSpecifications(product: Product): Specification[] {
  return [
    { label: "Brand", value: product.brand },
    { label: "Category", value: formatCategoryLabel(product.categorySlug) },
    { label: "SKU", value: product.sku },
    { label: "Rating", value: `${product.rating} / 5 (${product.reviewCount} reviews)` },
    { label: "Units Sold", value: `${product.soldCount}+` },
    { label: "Availability", value: product.inStock ? "In Stock" : "Out of Stock" },
    { label: "Delivery", value: "Nationwide, 2-5 days" },
  ];
}

/**
 * Detail copy: the seed's unique selling paragraph, followed by a shared
 * reseller-facing closing paragraph.
 */
function buildDescription(product: Product): string {
  const seed = catalogProductById(product.id);
  const category = formatCategoryLabel(product.categorySlug).toLowerCase();
  const lead =
    seed?.pitch ??
    `The ${product.name} by ${product.brand} is one of Bitoron's top-moving ${category} products.`;

  return (
    `${lead} With ${product.soldCount}+ units already sold, it is a proven mover in the ` +
    `${category} range. Resell it to your customers and earn ৳${product.profit} on every ` +
    `order — no upfront stock, no packing, no hassle. Bitoron handles sourcing and ` +
    `nationwide delivery while you focus on selling.`
  );
}

function buildReviews(product: Product): ProductReview[] {
  return reviewsForProduct(product.id)
    .filter((review) => review.status === "PUBLISHED")
    .map((review) => ({
      id: review.id,
      author: reviewerNameFor(review.userId),
      rating: review.rating,
      title: review.title,
      body: review.body,
      date: formatReviewDate(review.daysAgo),
      verifiedPurchase: review.verifiedPurchase,
    }))
    .sort((a, b) => b.rating - a.rating);
}

function buildProductDetail(product: Product): ProductDetail {
  const seed = catalogProductById(product.id);

  return {
    ...product,
    description: buildDescription(product),
    gallery: buildGallery(product),
    specifications: [...(seed?.specs ?? []), ...buildBaseSpecifications(product)],
    reviews: buildReviews(product),
    content: getContent(product.id),
  };
}

/** Full mock detail catalog, derived from the shared product list. */
export const productDetails: ProductDetail[] = allProducts.map(buildProductDetail);

/** Looks up a product detail by its slug (product id doubles as the slug). */
export function getProductDetail(slug: string): ProductDetail | undefined {
  return productDetails.find((detail) => detail.id === slug);
}

/** All slugs, for static generation of the detail routes. */
export function getAllProductSlugs(): string[] {
  return productDetails.map((detail) => detail.id);
}
