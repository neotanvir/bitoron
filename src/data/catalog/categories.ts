import type { CatalogCategorySeed } from "./types";

/**
 * The nine storefront categories. Slugs match the links in
 * `src/data/navigation.ts`, so every category in the header and homepage grid
 * resolves to a real, populated category.
 */
export const catalogCategories: CatalogCategorySeed[] = [
  {
    id: "cat_electronics",
    name: "Electronics",
    slug: "electronics",
    description: "Smart watches, audio, mobile accessories, and everyday gadgets.",
    position: 1,
  },
  {
    id: "cat_beauty",
    name: "Beauty & Personal Care",
    slug: "beauty-personal-care",
    description: "Skincare, makeup, fragrance, and grooming essentials.",
    position: 2,
  },
  {
    id: "cat_fashion",
    name: "Fashion & Accessories",
    slug: "fashion-accessories",
    description: "Bags, wallets, footwear, eyewear, and wardrobe staples.",
    position: 3,
  },
  {
    id: "cat_home",
    name: "Home & Kitchen",
    slug: "home-kitchen",
    description: "Cookware, small appliances, storage, and home comforts.",
    position: 4,
  },
  {
    id: "cat_health",
    name: "Health & Wellness",
    slug: "health-wellness",
    description: "Supplements, monitoring devices, and personal health care.",
    position: 5,
  },
  {
    id: "cat_sports",
    name: "Sports & Outdoors",
    slug: "sports-outdoors",
    description: "Home fitness, yoga, cycling, and outdoor gear.",
    position: 6,
  },
  {
    id: "cat_baby",
    name: "Baby & Kids",
    slug: "baby-kids",
    description: "Feeding, strollers, toys, and everyday baby care.",
    position: 7,
  },
  {
    id: "cat_books",
    name: "Books & Stationery",
    slug: "books-stationery",
    description: "Notebooks, pens, planners, and reading for every age.",
    position: 8,
  },
  {
    id: "cat_automotive",
    name: "Automotive",
    slug: "automotive",
    description: "Car care, accessories, and roadside essentials.",
    position: 9,
  },
  {
    id: "cat_foods",
    name: "Foods & Organic",
    slug: "foods",
    description: "Organic foods, honey, and snacks.",
    position: 10,
  },
  {
    id: "cat_honey",
    name: "Raw Honey",
    slug: "honey",
    description: "Pure Sundarban honey.",
    position: 11,
  },
];

const slugById = new Map(catalogCategories.map((category) => [category.id, category.slug]));
const nameById = new Map(catalogCategories.map((category) => [category.id, category.name]));

export function categorySlugFor(categoryId: string): string {
  return slugById.get(categoryId) ?? categoryId;
}

export function categoryNameFor(categoryId: string): string {
  return nameById.get(categoryId) ?? categoryId;
}
