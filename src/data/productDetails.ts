import { allProducts, categoryOptions } from "@/data/products";
import type { GalleryImage, ProductDetail, Specification } from "@/lib/productDetail";
import type { Product } from "@/lib/types";

const GALLERY_TONE_SEQUENCE: Product["tone"][] = [
  "orange",
  "sky",
  "rose",
  "emerald",
  "violet",
  "amber",
];

/** Resolves a category slug to its human label, reusing the listing's derived options. */
export function formatCategoryLabel(slug: string): string {
  return categoryOptions.find((option) => option.id === slug)?.label ?? slug;
}

/**
 * Builds four gallery tiles for a product: its own tone first, followed by
 * rotating brand tones so every product shows a small, visually varied
 * thumbnail strip until real photography exists.
 */
function buildGallery(product: Product): GalleryImage[] {
  const tones: Product["tone"][] = [product.tone];
  for (const tone of GALLERY_TONE_SEQUENCE) {
    if (tones.length >= 4) break;
    if (!tones.includes(tone)) tones.push(tone);
  }
  return tones.map((tone, index) => ({ id: `${product.id}-img-${index + 1}`, tone }));
}

/** Curated, product-specific spec rows keyed by product id (optional overrides). */
const specOverrides: Record<string, Specification[]> = {
  "t900-ultra-smart-watch": [
    { label: "Display", value: '1.92" HD Touch' },
    { label: "Battery", value: "300mAh, up to 5 days" },
    { label: "Connectivity", value: "Bluetooth 5.2" },
    { label: "Water Resistance", value: "IP67" },
  ],
  "pro-wireless-earbuds": [
    { label: "Driver", value: "13mm Dynamic" },
    { label: "Battery", value: "4h + 20h case" },
    { label: "Connectivity", value: "Bluetooth 5.3" },
    { label: "Noise Control", value: "ENC Calls" },
  ],
  "portable-juicer-blender": [
    { label: "Capacity", value: "380 ml" },
    { label: "Motor", value: "USB Rechargeable" },
    { label: "Blades", value: "6 Stainless Steel" },
    { label: "Material", value: "BPA-free Tritan" },
  ],
};

/**
 * Base specifications derived from the catalog fields every product already
 * has, so any product renders a sensible spec table even without a curated
 * override.
 */
function buildBaseSpecifications(product: Product): Specification[] {
  return [
    { label: "Brand", value: product.brand },
    { label: "Category", value: formatCategoryLabel(product.categorySlug) },
    { label: "Rating", value: `${product.rating} / 5 (${product.reviewCount} reviews)` },
    { label: "Units Sold", value: `${product.soldCount}+` },
    { label: "Availability", value: product.inStock ? "In Stock" : "Out of Stock" },
    { label: "Delivery", value: "Nationwide, 2-5 days" },
  ];
}

function buildDescription(product: Product): string {
  const category = formatCategoryLabel(product.categorySlug).toLowerCase();
  return (
    `The ${product.name} by ${product.brand} is one of Bitoron's top-moving ${category} ` +
    `products, with ${product.soldCount}+ units already sold. Resell it to your customers ` +
    `and earn a healthy margin on every order — no upfront stock, no packing, no hassle. ` +
    `Bitoron handles sourcing and nationwide delivery while you focus on selling.`
  );
}

function buildProductDetail(product: Product): ProductDetail {
  return {
    ...product,
    description: buildDescription(product),
    gallery: buildGallery(product),
    specifications: [
      ...(specOverrides[product.id] ?? []),
      ...buildBaseSpecifications(product),
    ],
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
