"use server";

import { catalogService } from "@/lib/services/catalogService";
import type { ProductQuery } from "@/lib/repositories";

export async function getStorefrontProductsAction(params: ProductQuery) {
  return catalogService.queryProducts(params);
}

export async function getStorefrontCategoriesAction() {
  return catalogService.getAllCategories();
}

export async function getStorefrontCategoryBySlugAction(slug: string) {
  return catalogService.getCategoryBySlug(slug);
}

export async function getStorefrontProductBySlugAction(slug: string) {
  const product = await catalogService.getProductBySlug(slug);
  if (!product) return null;

  const variants = await catalogService.getVariantsByProduct(product.id);
  return { product, variants };
}
