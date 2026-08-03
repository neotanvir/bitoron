"use server";

import { catalogService } from "@/lib/services/catalogService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { requireRole } from "@/lib/auth/serverAuth";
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
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const category = await catalogService.createCategory({
    name: input.name,
    slug: input.slug,
    parentId: input.parentId ?? null,
    description: input.description ?? null,
    imageUrl: input.imageUrl ?? null,
    position: input.position ?? 0,
  });

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "CATEGORY_CREATED",
    targetType: "Category",
    targetId: category.id,
    remarks: category.name,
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
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const category = await catalogService.updateCategory(id, input);
  await AuditLogService.logAction({
    actorId: admin.id,
    action: "CATEGORY_UPDATED",
    targetType: "Category",
    targetId: id,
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
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const brand = await catalogService.createBrand({
    name: input.name,
    slug: input.slug,
    logoUrl: input.logoUrl ?? null,
    description: input.description ?? null,
  });

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "BRAND_CREATED",
    targetType: "Brand",
    targetId: brand.id,
    remarks: brand.name,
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
  minSellingPrice?: number;
  basePrice?: number;
  cost: number;
  compareAtPrice?: number | null;
  status?: ProductStatus;
}) {
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const product = await catalogService.createProduct({
    name: input.name,
    slug: input.slug,
    categoryId: input.categoryId,
    brandId: input.brandId ?? null,
    description: input.description ?? null,
    price: input.price,
    minSellingPrice: input.minSellingPrice ?? input.price,
    basePrice: input.basePrice ?? input.cost,
    cost: input.cost,
    compareAtPrice: input.compareAtPrice ?? null,
    status: input.status ?? "ACTIVE",
    ratingAverage: 0,
    ratingCount: 0,
    publishedAt: new Date(),
  });

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "PRODUCT_CREATED",
    targetType: "Product",
    targetId: product.id,
    remarks: product.name,
  });

  revalidatePath("/admin/products");
  return product;
}
