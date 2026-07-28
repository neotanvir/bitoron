"use server";

import { catalogService } from "@/lib/services/catalogService";
import { auditService } from "@/lib/services/auditService";
import type { ProductStatus } from "@/lib/database";
import { revalidatePath } from "next/cache";

export async function createCategoryAction(input: {
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  position?: number;
}) {
  const category = await catalogService.createCategory({
    name: input.name,
    slug: input.slug,
    parentId: input.parentId ?? null,
    description: input.description ?? null,
    imageUrl: input.imageUrl ?? null,
    position: input.position ?? 0,
  });

  await auditService.logEvent({
    action: "CATEGORY_CREATED",
    entityType: "Category",
    entityId: category.id,
    details: { name: category.name, slug: category.slug },
  });

  revalidatePath("/admin/categories");
  return category;
}

export async function updateCategoryAction(
  id: string,
  input: {
    name?: string;
    slug?: string;
    parentId?: string | null;
    description?: string | null;
    imageUrl?: string | null;
    position?: number;
  }
) {
  const category = await catalogService.updateCategory(id, input);
  await auditService.logEvent({
    action: "CATEGORY_UPDATED",
    entityType: "Category",
    entityId: id,
    details: input,
  });
  revalidatePath("/admin/categories");
  return category;
}

export async function createBrandAction(input: {
  name: string;
  slug: string;
  logoUrl?: string | null;
  description?: string | null;
}) {
  const brand = await catalogService.createBrand({
    name: input.name,
    slug: input.slug,
    logoUrl: input.logoUrl ?? null,
    description: input.description ?? null,
  });

  await auditService.logEvent({
    action: "BRAND_CREATED",
    entityType: "Brand",
    entityId: brand.id,
    details: { name: brand.name, slug: brand.slug },
  });

  revalidatePath("/admin/brands");
  return brand;
}

export async function createProductAction(input: {
  name: string;
  slug: string;
  categoryId: string;
  brandId?: string | null;
  description?: string | null;
  price: number;
  cost: number;
  compareAtPrice?: number | null;
  status?: ProductStatus;
}) {
  const product = await catalogService.createProduct({
    name: input.name,
    slug: input.slug,
    categoryId: input.categoryId,
    brandId: input.brandId ?? null,
    description: input.description ?? null,
    price: input.price,
    cost: input.cost,
    compareAtPrice: input.compareAtPrice ?? null,
    status: input.status ?? "ACTIVE",
    ratingAverage: 0,
    ratingCount: 0,
    publishedAt: new Date(),
  });

  await auditService.logEvent({
    action: "PRODUCT_CREATED",
    entityType: "Product",
    entityId: product.id,
    details: { name: product.name, price: product.price, cost: product.cost },
  });

  revalidatePath("/admin/products");
  return product;
}
