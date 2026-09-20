"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { revalidatePath, revalidateTag } from "next/cache";
// Product and category writes change which ids belong in a homepage rail and
// which categories are featured — the only catalog structure that is cached.
// revalidatePath does not clear unstable_cache entries, so the tag is
// revalidated alongside it. See lib/cache/publicCatalogCache.ts.
import { PUBLIC_CATALOG_TAG } from "@/lib/cache/publicCatalogCache";
import { Prisma, type ProductStatus } from "@prisma/client";
import { getMediaUrl } from "@/lib/media";
import { ensureProductMediaFolder } from "@/lib/media/productFolder";
import { computeImageSyncPlan } from "@/lib/admin/products/imageSync";
import {
  HOMEPAGE_SECTION_MAX_PRODUCTS,
  buildPlacementPlan,
  sectionLabel,
  type ManualHomepageSection,
  type PlacementPlanResult,
} from "@/lib/homepage/productPlacement";

/** Homepage rail membership submitted from the product form. */
export interface HomepagePlacementInput {
  section: ManualHomepageSection;
  enabled: boolean;
  priority?: number | string;
}

/**
 * Writes one product's homepage rail membership.
 *
 * Each section is handled independently: ticked sections are upserted (so an
 * existing membership keeps its row and only the priority changes), unticked
 * sections have their row deleted. Nothing here touches a section the plan does
 * not mention, which is what keeps the three rails from interfering.
 *
 * Passing a null plan means the caller submitted no placement fields — existing
 * placements are then left exactly as they are.
 */
async function applyPlacementPlan(
  tx: Prisma.TransactionClient,
  productId: string,
  plan: Extract<PlacementPlanResult, { ok: true }> | null,
): Promise<void> {
  if (!plan) return;

  for (const removal of plan.removals) {
    await tx.homepageProductPlacement.deleteMany({ where: { productId, section: removal } });
  }

  for (const upsert of plan.upserts) {
    await tx.homepageProductPlacement.upsert({
      where: { section_productId: { section: upsert.section, productId } },
      create: { productId, section: upsert.section, priority: upsert.priority },
      update: { priority: upsert.priority },
    });
  }
}

/**
 * Validates a placement submission and enforces the 10-product cap per rail.
 *
 * The cap is checked against what the section would contain *after* this write,
 * excluding the product being edited so re-saving an existing member is never
 * blocked by its own row.
 */
async function preparePlacementPlan(
  placements: HomepagePlacementInput[] | undefined,
  productId: string | null,
): Promise<{ ok: true; plan: Extract<PlacementPlanResult, { ok: true }> | null } | { ok: false; error: string }> {
  if (!placements) return { ok: true, plan: null };

  const plan = buildPlacementPlan(placements);
  if (!plan.ok) return { ok: false, error: plan.error };

  for (const upsert of plan.upserts) {
    const existing = await prisma.homepageProductPlacement.count({
      where: {
        section: upsert.section,
        ...(productId ? { productId: { not: productId } } : {}),
      },
    });
    if (existing >= HOMEPAGE_SECTION_MAX_PRODUCTS) {
      return {
        ok: false,
        error: `${sectionLabel(upsert.section)} already has the maximum of ${HOMEPAGE_SECTION_MAX_PRODUCTS} products. Remove one before adding another.`,
      };
    }
  }

  return { ok: true, plan };
}

/**
 * Guarantees at most one default variant, server-side.
 *
 * The client already normalises this, but the browser is not trusted: an
 * arbitrary payload could flag every variant. Applied immediately before
 * persisting on both the create and update paths. First flagged wins, and a
 * set with no flag stays without one (no default is a valid state).
 */
function normalizeSingleDefault(variants: AdminVariantInput[]): AdminVariantInput[] {
  let seen = false;
  return variants.map((v) => {
    if (!v.isDefault) return v;
    if (seen) return { ...v, isDefault: false };
    seen = true;
    return v;
  });
}

export interface AdminProductListItem {
  id: string;
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  brandId: string | null;
  brandName: string | null;
  price: number;
  minSellingPrice: number;
  basePrice: number;
  cost: number;
  resellerPrice: number | null;
  isAvailableForCustomers: boolean;
  isAvailableForResellers: boolean;
  compareAtPrice: number | null;
  stockQuantity: number;
  status: ProductStatus;
  imageUrl: string | null;
  ratingAverage: number;
  createdAt: string;
}

export interface AdminVariantInput {
  sku: string;
  name: string;
  price: number;
  cost?: number;
  compareAtPrice?: number | null;
  stock: number;
  attributes: Record<string, string>;
  /** Optional per-variant image URL; null/undefined means the variant has none. */
  imageUrl?: string | null;
  /** MediaAsset the variant image came from, keeping it linked to the media library. */
  mediaAssetId?: string | null;
  /** At most one per product — enforced server-side before persisting. */
  isDefault?: boolean;
}

export interface AdminProductImageInput {
  /** Existing ProductImage id when the image stays attached — enables diff-based sync (Stage 3B). */
  id?: string;
  url: string;
  /** Display name; persisted as the `alt` column. */
  name?: string;
  /** Links to the provider-agnostic MediaAsset row (see src/lib/media/), when the image was uploaded through the media layer rather than picked from a legacy/mock source. */
  mediaAssetId?: string | null;
}

export interface CreateAdminProductInput {
  /** Optional pre-allocated CUID for the product row (used to match uploaded image folder bitoron/products/{id}). */
  id?: string;
  name: string;
  slug?: string;
  sku?: string;
  categoryId: string;
  brandId?: string | null;
  description?: string;
  price: number;
  minSellingPrice?: number;
  basePrice?: number;
  cost?: number;
  /** What Bitoron charges a reseller for this product. Omitted → falls back to cost. */
  resellerPrice?: number | null;
  isAvailableForCustomers?: boolean;
  isAvailableForResellers?: boolean;
  compareAtPrice?: number | null;
  stockQuantity?: number;
  status?: ProductStatus;
  images?: AdminProductImageInput[];
  /** Variable-product variant matrix. Omitted/empty → a single "Default" variant is created (simple product). */
  variants?: AdminVariantInput[];
  /** Homepage rail membership. Omit entirely to leave existing placements untouched. */
  homepagePlacements?: HomepagePlacementInput[];
  /**
   * Saves as a DRAFT instead of publishing — bypasses the required-fields
   * and pricing-invariant checks below (a draft may be incomplete) and
   * forces `status: "DRAFT"` regardless of whatever `status` is passed.
   */
  saveAsDraft?: boolean;
}

export interface UpdateAdminProductInput {
  id: string;
  name?: string;
  slug?: string;
  sku?: string;
  categoryId?: string;
  brandId?: string | null;
  description?: string | null;
  price?: number;
  minSellingPrice?: number;
  basePrice?: number;
  cost?: number;
  resellerPrice?: number | null;
  isAvailableForCustomers?: boolean;
  isAvailableForResellers?: boolean;
  compareAtPrice?: number | null;
  stockQuantity?: number;
  status?: ProductStatus;
  images?: AdminProductImageInput[];
  /** When provided, replaces the product's full variant set (see updateAdminProductAction). Omit to leave variants untouched. */
  variants?: AdminVariantInput[];
  /** Homepage rail membership. Omit entirely to leave existing placements untouched. */
  homepagePlacements?: HomepagePlacementInput[];
  /** Same meaning as on `CreateAdminProductInput` — see there. */
  saveAsDraft?: boolean;
}

/** Helper to generate a URL-safe slug from product name */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Resolves a category for a draft product that was saved without one — a
 * draft is allowed to be incomplete, but `Product.categoryId` is a required
 * (non-nullable) foreign key, so *something* valid must be stored. Falls
 * back to whichever category happens to sort first; the admin picks the
 * real category before publishing (the publish-required-fields check
 * enforces that a category was deliberately chosen, not left on this
 * placeholder).
 */
async function resolveDraftCategoryId(categoryId: string | undefined): Promise<
  { ok: true; categoryId: string } | { ok: false; error: string }
> {
  if (categoryId) return { ok: true, categoryId };
  const fallback = await prisma.category.findFirst({ orderBy: { name: "asc" }, select: { id: true } });
  if (!fallback) {
    return { ok: false, error: "Create at least one category before saving a product draft." };
  }
  return { ok: true, categoryId: fallback.id };
}

/**
 * Guarantees a unique product slug for draft saves specifically — a draft
 * must always succeed even with minimal/duplicate-prone input (e.g. two
 * untitled drafts both resolving to "untitled-draft"), unlike the normal
 * publish path where a genuine slug collision is a real validation error
 * the admin should see and fix (handled by `handleActionError`'s P2002
 * branch below).
 */
async function ensureUniqueDraftSlug(baseSlug: string, excludeId?: string): Promise<string> {
  const base = baseSlug || `draft-${Date.now()}`;
  let candidate = base;
  let suffix = 2;
  // A handful of drafts sharing a base slug is the realistic ceiling here;
  // this loop terminates once a free slug is found.
  while (
    await prisma.product.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    })
  ) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/** Error handler for Prisma known request errors */
function handleActionError(error: unknown, fallbackMessage: string): { success: false; error: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = error.meta?.target;
      const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");
      if (targetStr.includes("slug")) {
        return { success: false, error: "A product with this URL slug already exists." };
      }
      if (targetStr.includes("sku")) {
        return { success: false, error: "A product variant with this SKU already exists." };
      }
      return { success: false, error: "A product with these unique details already exists." };
    }
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { success: false, error: message };
}

/**
 * Fetches admin products list from Prisma with optional search and filters.
 */
export async function getAdminProductsAction(params?: {
  search?: string;
  categoryId?: string;
  brandId?: string;
  status?: ProductStatus | "";
}): Promise<{
  success: boolean;
  products: AdminProductListItem[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const query = params?.search?.trim().toLowerCase();

    const dbProducts = await prisma.product.findMany({
      where: {
        deletedAt: null,
        ...(params?.status ? { status: params.status } : {}),
        ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
        ...(params?.brandId ? { brandId: params.brandId } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { slug: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
                { variants: { some: { sku: { contains: query, mode: "insensitive" } } } },
              ],
            }
          : {}),
      },
      include: {
        category: true,
        brand: true,
        images: {
          orderBy: { position: "asc" },
          take: 1,
          include: { mediaAsset: { select: { publicUrl: true } } },
        },
        variants: {
          include: {
            inventory: true,
          },
          orderBy: { position: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const products: AdminProductListItem[] = dbProducts.map((p) => {
      const primaryVariant = p.variants[0];
      const stockQuantity = p.variants.reduce(
        (sum, v) => sum + (v.inventory?.quantity ?? 0),
        0
      );

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        sku: primaryVariant?.sku || p.slug.toUpperCase(),
        categoryId: p.categoryId,
        categoryName: p.category.name,
        brandId: p.brandId,
        brandName: p.brand?.name ?? null,
        price: Number(p.price),
        minSellingPrice: Number(p.minSellingPrice),
        basePrice: Number(p.basePrice),
        cost: Number(p.cost),
        resellerPrice: p.resellerPrice != null ? Number(p.resellerPrice) : null,
        isAvailableForCustomers: p.isAvailableForCustomers,
        isAvailableForResellers: p.isAvailableForResellers,
        compareAtPrice: p.compareAtPrice ? Number(p.compareAtPrice) : null,
        stockQuantity,
        status: p.status,
        imageUrl: p.images[0] ? getMediaUrl(p.images[0]) : null,
        ratingAverage: p.ratingAverage,
        createdAt: p.createdAt.toISOString(),
      };
    });

    return { success: true, products };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch admin products.";
    return { success: false, products: [], error: message };
  }
}

export interface AdminProductDetail extends AdminProductListItem {
  description: string;
  images: Array<{ id: string; url: string; name: string }>;
  productType: "SIMPLE" | "VARIABLE";
  attributes: Array<{ id: string; name: string; options: string[] }>;
  variants: Array<{
    id: string;
    sku: string;
    name: string;
    price: number;
    cost: number;
    compareAtPrice: number | null;
    resellerPrice: number | null;
    stock: number;
    attributes: Record<string, string>;
    imageUrl: string | null;
    mediaAssetId: string | null;
    isDefault: boolean;
  }>;
}

/**
 * Full single-product detail for the edit form — includes every image and
 * every variant (with attributes), which the list view deliberately omits.
 * The Attributes UI is reconstructed from the variants' attribute keys/values
 * so an existing variable product re-opens with its options pre-filled.
 */
export async function getAdminProductDetailAction(
  id: string
): Promise<{ success: boolean; product?: AdminProductDetail; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const p = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        brand: true,
        images: {
          orderBy: { position: "asc" },
          include: { mediaAsset: { select: { publicUrl: true } } },
        },
        variants: { include: { inventory: true }, orderBy: { position: "asc" } },
      },
    });
    if (!p) {
      return { success: false, error: "Product not found." };
    }

    const primaryVariant = p.variants[0];
    const stockQuantity = p.variants.reduce((sum, v) => sum + (v.inventory?.quantity ?? 0), 0);

    const variants = p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      name: v.name,
      price: v.price != null ? Number(v.price) : 0,
      cost: v.cost != null ? Number(v.cost) : 0,
      compareAtPrice: v.compareAtPrice != null ? Number(v.compareAtPrice) : null,
      resellerPrice: v.resellerPrice != null ? Number(v.resellerPrice) : null,
      stock: v.inventory?.quantity ?? 0,
      attributes: (v.attributes as Record<string, string>) ?? {},
      imageUrl: v.imageUrl ?? null,
      mediaAssetId: v.mediaAssetId ?? null,
      isDefault: v.isDefault,
    }));

    // Reconstruct attribute definitions from the union of keys/values used
    // across all variants (attributes aren't stored separately from variants).
    const attributeOptions = new Map<string, Set<string>>();
    for (const v of variants) {
      for (const [key, value] of Object.entries(v.attributes)) {
        if (!attributeOptions.has(key)) attributeOptions.set(key, new Set());
        attributeOptions.get(key)!.add(value);
      }
    }
    const attributes = Array.from(attributeOptions.entries()).map(([name, options], idx) => ({
      id: `attr_${idx}_${name}`,
      name,
      options: Array.from(options),
    }));

    const product: AdminProductDetail = {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: primaryVariant?.sku || p.slug.toUpperCase(),
      categoryId: p.categoryId,
      categoryName: p.category.name,
      brandId: p.brandId,
      brandName: p.brand?.name ?? null,
      price: Number(p.price),
      minSellingPrice: Number(p.minSellingPrice),
      basePrice: Number(p.basePrice),
      cost: Number(p.cost),
      resellerPrice: p.resellerPrice != null ? Number(p.resellerPrice) : null,
      isAvailableForCustomers: p.isAvailableForCustomers,
      isAvailableForResellers: p.isAvailableForResellers,
      compareAtPrice: p.compareAtPrice ? Number(p.compareAtPrice) : null,
      stockQuantity,
      status: p.status,
      imageUrl: p.images[0] ? getMediaUrl(p.images[0]) : null,
      ratingAverage: p.ratingAverage,
      createdAt: p.createdAt.toISOString(),
      description: p.description ?? "",
      images: p.images.map((img) => ({
        id: img.id,
        url: getMediaUrl(img),
        // Truthful alt round-trip (Stage 3B): no cosmetic fallback, so a
        // no-change save can detect "no change" instead of smearing a
        // placeholder string into the alt column.
        name: img.alt ?? "",
        mediaAssetId: img.mediaAssetId ?? null,
      })),
      productType: variants.length > 1 ? "VARIABLE" : "SIMPLE",
      attributes,
      variants,
    };

    return { success: true, product };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch product.";
    return { success: false, error: message };
  }
}

/**
 * Creates a new Product + Variant + Stock entry in Prisma.
 * Strictly enforces pricing invariant: price >= minSellingPrice >= basePrice (cost).
 */
export async function createAdminProductAction(
  input: CreateAdminProductInput
): Promise<{ success: boolean; productId?: string; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const isDraft = input.saveAsDraft === true;

    if (!isDraft) {
      // Required-for-publish fields — lists every missing one (not just the
      // first) so the admin can fix them all in one pass. A variable
      // product's stock lives on its variants, so the top-level
      // stockQuantity is only required when no variant matrix was submitted.
      const missing: string[] = [];
      if (!input.name?.trim()) missing.push("Product Name");
      if (!input.categoryId) missing.push("Category");
      if (input.price === undefined || input.price <= 0) missing.push("Price");
      const hasVariants = (input.variants?.length ?? 0) > 0;
      if (!hasVariants && (input.stockQuantity === undefined || input.stockQuantity <= 0)) {
        missing.push("Stock Quantity");
      }
      if (!input.images || input.images.length === 0) missing.push("Product Image");

      if (missing.length > 0) {
        return { success: false, error: `Please complete the following required fields: ${missing.join(", ")}.` };
      }
    }

    const costVal = input.cost ?? input.basePrice ?? 0;
    const basePriceVal = input.basePrice ?? costVal;
    const minSellingVal = input.minSellingPrice ?? input.price ?? 0;
    const priceVal = input.price ?? 0;

    // Enforce pricing invariant: price >= minSellingPrice >= basePrice —
    // skipped for drafts, which are explicitly allowed to be incomplete or
    // internally inconsistent until the admin publishes them.
    if (!isDraft) {
      if (minSellingVal < basePriceVal) {
        return {
          success: false,
          error: `Minimum selling price (${minSellingVal}) cannot be less than base cost (${basePriceVal}).`,
        };
      }
      if (priceVal < minSellingVal) {
        return {
          success: false,
          error: `Customer selling price (${priceVal}) cannot be less than minimum selling price (${minSellingVal}).`,
        };
      }
    }

    let categoryId = input.categoryId;
    if (isDraft) {
      const resolved = await resolveDraftCategoryId(input.categoryId);
      if (!resolved.ok) return { success: false, error: resolved.error };
      categoryId = resolved.categoryId;
    }

    const name = isDraft ? input.name.trim() || "Untitled Draft" : input.name.trim();
    const baseSlug = input.slug?.trim() ? slugify(input.slug) : slugify(name);
    const slug = isDraft ? await ensureUniqueDraftSlug(baseSlug) : baseSlug;
    const sku = input.sku?.trim().toUpperCase() || `${slug.toUpperCase()}-DEF`;

    // Validated before the transaction opens so an invalid priority or a full
    // rail fails fast with a clear message instead of rolling back a product.
    const placementPrep = await preparePlacementPlan(input.homepagePlacements, null);
    if (!placementPrep.ok) return { success: false, error: placementPrep.error };
    const placementPlan = placementPrep.plan;

    const productId = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          ...(input.id ? { id: input.id } : {}),
          name,
          slug,
          categoryId,
          brandId: input.brandId || null,
          description: input.description?.trim() || null,
          price: priceVal,
          minSellingPrice: minSellingVal,
          basePrice: basePriceVal,
          cost: costVal,
          resellerPrice: input.resellerPrice ?? null,
          isAvailableForCustomers: input.isAvailableForCustomers ?? true,
          isAvailableForResellers: input.isAvailableForResellers ?? true,
          compareAtPrice: input.compareAtPrice || null,
          // A draft always saves as DRAFT regardless of whatever `status`
          // was passed — never publishedAt, since it hasn't gone live.
          status: isDraft ? "DRAFT" : input.status || "ACTIVE",
          publishedAt: isDraft ? null : new Date(),
          createdBy: admin.id,
        },
      });

      // Variable products submit a generated variant matrix; simple products
      // (and variable products with no matrix generated yet) fall back to a
      // single "Default" variant, exactly as before.
      const variantInputs: AdminVariantInput[] =
        input.variants && input.variants.length > 0
          ? normalizeSingleDefault(input.variants)
          : [
              {
                sku,
                name: "Default",
                price: priceVal,
                cost: costVal,
                compareAtPrice: input.compareAtPrice ?? null,
                stock: input.stockQuantity ?? 10,
                attributes: {},
              },
            ];

      // Each variant+inventory pair runs concurrently (not one at a time) —
      // a variable product can have dozens of variants, and awaiting them
      // sequentially inside the transaction was slow enough to blow past
      // Prisma's interactive-transaction timeout on a remote DB.
      await Promise.all(
        variantInputs.map(async (v, position) => {
          const createdVariant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: v.sku.trim().toUpperCase(),
              name: v.name || "Default",
              attributes: v.attributes,
              price: v.price,
              cost: v.cost ?? costVal,
              compareAtPrice: v.compareAtPrice ?? null,
              imageUrl: v.imageUrl ?? null,
              mediaAssetId: v.mediaAssetId ?? null,
              isDefault: Boolean(v.isDefault),
              position,
            },
          });

          await tx.inventory.create({
            data: {
              variantId: createdVariant.id,
              quantity: v.stock,
              reserved: 0,
            },
          });
        }),
      );

      // Create images if provided
      if (input.images && input.images.length > 0) {
        await tx.productImage.createMany({
          data: input.images.map((image, idx) => ({
            productId: product.id,
            url: image.url,
            alt: image.name?.trim() || null,
            mediaAssetId: image.mediaAssetId ?? null,
            position: idx,
          })),
        });
      }

      // Stage 3F: register the product's MediaFolder inside the create tx
      // (id-first path; adopts the bare draft-upload folder when draft
      // assets already exist there so images stay together).
      await ensureProductMediaFolder(tx, product.id, name);

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "PRODUCT_CREATED",
          entityType: "Product",
          entityId: product.id,
          details: { remarks: product.name },
        },
      });

      // Homepage rail membership. Applied inside the same transaction so a
      // product is never created with half its placements. A product with no
      // selections gets no rows at all — new products never silently join a
      // manual rail.
      await applyPlacementPlan(tx, product.id, placementPlan);

      return product.id;
    }, { timeout: 15000 });

    revalidatePath("/admin/products");
    revalidatePath("/products");
    revalidatePath("/");
    revalidateTag(PUBLIC_CATALOG_TAG);
    return { success: true, productId };
  } catch (error) {
    return handleActionError(error, "Failed to create product.");
  }
}

/**
 * Updates an existing Product & Variant in Prisma.
 * Strictly enforces pricing invariant: price >= minSellingPrice >= basePrice (cost).
 */
export async function updateAdminProductAction(
  input: UpdateAdminProductInput
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const existing = await prisma.product.findUnique({
      where: { id: input.id },
      include: { variants: true },
    });

    if (!existing) {
      return { success: false, error: "Product not found." };
    }

    const isDraft = input.saveAsDraft === true;

    if (!isDraft) {
      const resolvedName = input.name !== undefined ? input.name : existing.name;
      const resolvedCategoryId = input.categoryId !== undefined ? input.categoryId : existing.categoryId;
      const resolvedPrice = input.price !== undefined ? input.price : Number(existing.price);
      const resolvedImages = input.images !== undefined ? input.images : null; // null = "not touched this submit"
      const hasVariants = (input.variants?.length ?? 0) > 0 || existing.variants.length > 1;
      const resolvedStock = input.stockQuantity;

      const missing: string[] = [];
      if (!resolvedName?.trim()) missing.push("Product Name");
      if (!resolvedCategoryId) missing.push("Category");
      if (resolvedPrice === undefined || resolvedPrice <= 0) missing.push("Price");
      if (!hasVariants && (resolvedStock === undefined || resolvedStock <= 0)) missing.push("Stock Quantity");
      if (resolvedImages !== null && resolvedImages.length === 0) missing.push("Product Image");

      if (missing.length > 0) {
        return { success: false, error: `Please complete the following required fields: ${missing.join(", ")}.` };
      }
    }

    const costVal = input.cost !== undefined ? input.cost : Number(existing.cost);
    const basePriceVal = input.basePrice !== undefined ? input.basePrice : Number(existing.basePrice);
    const minSellingVal = input.minSellingPrice !== undefined ? input.minSellingPrice : Number(existing.minSellingPrice);
    const priceVal = input.price !== undefined ? input.price : Number(existing.price);

    // Pricing invariant — skipped for drafts, same reasoning as create.
    if (!isDraft) {
      if (minSellingVal < basePriceVal) {
        return {
          success: false,
          error: `Minimum selling price (${minSellingVal}) cannot be less than base cost (${basePriceVal}).`,
        };
      }
      if (priceVal < minSellingVal) {
        return {
          success: false,
          error: `Customer selling price (${priceVal}) cannot be less than minimum selling price (${minSellingVal}).`,
        };
      }
    }

    // Same pre-validation as create; the edited product is excluded from the
    // cap count so re-saving an existing member never trips the limit.
    const placementPrep = await preparePlacementPlan(input.homepagePlacements, input.id);
    if (!placementPrep.ok) return { success: false, error: placementPrep.error };
    const placementPlan = placementPrep.plan;

    await prisma.$transaction(async (tx) => {
      const updatedSlug = input.slug?.trim() ? slugify(input.slug) : undefined;

      await tx.product.update({
        where: { id: input.id },
        data: {
          name: input.name !== undefined ? input.name.trim() : existing.name,
          slug: updatedSlug,
          categoryId: input.categoryId !== undefined ? input.categoryId : existing.categoryId,
          brandId: input.brandId !== undefined ? input.brandId : existing.brandId,
          description: input.description !== undefined ? input.description : existing.description,
          price: priceVal,
          minSellingPrice: minSellingVal,
          basePrice: basePriceVal,
          cost: costVal,
          resellerPrice: input.resellerPrice !== undefined ? input.resellerPrice : existing.resellerPrice,
          isAvailableForCustomers:
            input.isAvailableForCustomers !== undefined
              ? input.isAvailableForCustomers
              : existing.isAvailableForCustomers,
          isAvailableForResellers:
            input.isAvailableForResellers !== undefined
              ? input.isAvailableForResellers
              : existing.isAvailableForResellers,
          compareAtPrice: input.compareAtPrice !== undefined ? input.compareAtPrice : existing.compareAtPrice,
          // A draft save always forces DRAFT regardless of whatever `status`
          // was passed, same as createAdminProductAction.
          status: isDraft ? "DRAFT" : input.status !== undefined ? input.status : existing.status,
          updatedBy: admin.id,
        },
      });

      // Stage 3F: a rename updates ONLY the MediaFolder display layer —
      // the registered cloudinaryFolder is immutable and Cloudinary is
      // never touched (no moves, no renames).
      if (input.name !== undefined && input.name.trim() && input.name.trim() !== existing.name) {
        await tx.mediaFolder.updateMany({
          where: { productId: input.id },
          data: { displayName: input.name.trim() },
        });
      }

      if (input.variants && input.variants.length > 0) {
        // Replace the full variant set. Safe to delete-and-recreate: OrderItem
        // and CartItem both reference variantId with onDelete: SetNull, so
        // historical orders (which keep their own denormalized product/price
        // snapshot) are unaffected — only the live variant rows change.
        await tx.productVariant.deleteMany({ where: { productId: input.id } });
        await Promise.all(
          normalizeSingleDefault(input.variants).map(async (v, position) => {
            const createdVariant = await tx.productVariant.create({
              data: {
                productId: input.id,
                sku: v.sku.trim().toUpperCase(),
                name: v.name || "Default",
                attributes: v.attributes,
                price: v.price,
                cost: v.cost ?? costVal,
                compareAtPrice: v.compareAtPrice ?? null,
                imageUrl: v.imageUrl ?? null,
                mediaAssetId: v.mediaAssetId ?? null,
                isDefault: Boolean(v.isDefault),
                position,
              },
            });
            await tx.inventory.create({
              data: { variantId: createdVariant.id, quantity: v.stock, reserved: 0 },
            });
          }),
        );
      } else {
        const primaryVariant = existing.variants[0];
        if (primaryVariant) {
          if (input.sku) {
            await tx.productVariant.update({
              where: { id: primaryVariant.id },
              data: { sku: input.sku.trim().toUpperCase() },
            });
          }

          if (input.stockQuantity !== undefined) {
            await tx.inventory.upsert({
              where: { variantId: primaryVariant.id },
              create: {
                variantId: primaryVariant.id,
                quantity: input.stockQuantity,
              },
              update: {
                quantity: input.stockQuantity,
              },
            });
          }
        }
      }

      if (input.images) {
        // Diff-based image sync (Stage 3B): kept images are UPDATEd in place
        // (stable ProductImage ids, no position renumbering churn, existing
        // mediaAssetId links preserved), new images are CREATEd, admin-removed
        // images have their row DELETEd. ProductImage is still a leaf table —
        // no dependents — but rows are now identified instead of replaced.
        const existingImages = await tx.productImage.findMany({
          where: { productId: input.id },
          select: { id: true, url: true, alt: true, position: true, mediaAssetId: true },
        });
        const plan = computeImageSyncPlan(existingImages, input.images);

        // Ownership guard: an incoming id that matches none of THIS product's
        // rows is either a client temp id (fine → create) or an id belonging
        // to another product (must be rejected, never written through).
        if (plan.unmatchedIds.length > 0) {
          const foreign = await tx.productImage.findMany({
            where: { id: { in: plan.unmatchedIds } },
            select: { id: true },
          });
          if (foreign.length > 0) {
            throw new Error(
              `Image(s) do not belong to this product and were rejected: ${foreign.map((f) => f.id).join(", ")}`,
            );
          }
        }

        for (const operation of plan.operations) {
          if (operation.op === "delete") {
            // Scoped delete — same guarantee as the scoped update below.
            await tx.productImage.deleteMany({
              where: { id: operation.id, productId: input.id },
            });
          } else if (operation.op === "update") {
            const updated = await tx.productImage.updateMany({
              where: { id: operation.id, productId: input.id },
              data: operation.data,
            });
            if (updated.count === 0) {
              throw new Error(`Image ${operation.id} no longer belongs to this product.`);
            }
          } else {
            await tx.productImage.create({
              data: { productId: input.id, ...operation.data },
            });
          }
        }
      }

      const priceChanges: Record<string, { from: number | null; to: number | null }> = {};
      const fieldsToCheck: Array<{
        field: string;
        from: Prisma.Decimal | number | null | undefined;
        to: number | null;
      }> = [
        { field: "price", from: existing.price, to: priceVal },
        { field: "compareAtPrice", from: existing.compareAtPrice, to: input.compareAtPrice !== undefined ? (input.compareAtPrice ?? null) : (existing.compareAtPrice != null ? Number(existing.compareAtPrice) : null) },
        { field: "cost", from: existing.cost, to: costVal },
        { field: "basePrice", from: existing.basePrice, to: basePriceVal },
        { field: "minSellingPrice", from: existing.minSellingPrice, to: minSellingVal },
        { field: "resellerPrice", from: existing.resellerPrice, to: input.resellerPrice !== undefined ? (input.resellerPrice ?? null) : (existing.resellerPrice != null ? Number(existing.resellerPrice) : null) },
      ];

      for (const item of fieldsToCheck) {
        const numFrom = item.from != null ? Number(item.from) : null;
        const numTo = item.to != null ? Number(item.to) : null;
        if (numFrom !== numTo) {
          priceChanges[item.field] = { from: numFrom, to: numTo };
        }
      }

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "PRODUCT_UPDATED",
          entityType: "Product",
          entityId: input.id,
          details: {
            remarks: `Updated product ${input.name || existing.name}`,
            ...(Object.keys(priceChanges).length > 0 ? { priceChanges } : {}),
          },
        },
      });

      // Homepage rail membership. `undefined` means the caller did not submit
      // placement fields at all, in which case existing placements are left
      // untouched rather than silently cleared.
      await applyPlacementPlan(tx, input.id, placementPlan);
    }, { timeout: 15000 });

    revalidatePath("/admin/products");
    revalidatePath("/products");
    revalidatePath("/");
    revalidateTag(PUBLIC_CATALOG_TAG);
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to update product.");
  }
}

/**
 * Soft deletes / deactivates product.
 */
export async function deleteAdminProductAction(
  productId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    await prisma.product.update({
      where: { id: productId },
      data: {
        status: "ARCHIVED",
        deletedAt: new Date(),
        updatedBy: admin.id,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "PRODUCT_DELETED",
      targetType: "Product",
      targetId: productId,
    });

    revalidatePath("/admin/products");
    revalidatePath("/products");
    revalidateTag(PUBLIC_CATALOG_TAG);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete product.";
    return { success: false, error: message };
  }
}

// Category Actions
export async function getAdminCategoriesAction() {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const categories = await prisma.category.findMany({
      where: { deletedAt: null },
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { position: "asc" },
    });
    return { success: true, categories };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch categories.";
    return { success: false, categories: [], error: message };
  }
}

export async function createCategoryAction(input: {
  name: string;
  slug?: string;
  parentId?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  position?: number;
}) {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const slug = input.slug?.trim() ? slugify(input.slug) : slugify(input.name);

    const category = await prisma.category.create({
      data: {
        name: input.name.trim(),
        slug,
        parentId: input.parentId || null,
        description: input.description?.trim() || null,
        imageUrl: input.imageUrl?.trim() || null,
        position: input.position ?? 0,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "CATEGORY_CREATED",
      targetType: "Category",
      targetId: category.id,
      remarks: category.name,
    });

    revalidatePath("/admin/categories");
    revalidateTag(PUBLIC_CATALOG_TAG);
    return { success: true, category };
  } catch (error) {
    return handleActionError(error, "Failed to create category.");
  }
}

// Brand Actions
export async function getAdminBrandsAction() {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const brands = await prisma.brand.findMany({
      where: { deletedAt: null },
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { name: "asc" },
    });
    return { success: true, brands };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch brands.";
    return { success: false, brands: [], error: message };
  }
}

export async function createBrandAction(input: {
  name: string;
  slug?: string;
  logoUrl?: string | null;
  description?: string | null;
}) {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const slug = input.slug?.trim() ? slugify(input.slug) : slugify(input.name);

    const brand = await prisma.brand.create({
      data: {
        name: input.name.trim(),
        slug,
        logoUrl: input.logoUrl?.trim() || null,
        description: input.description?.trim() || null,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "BRAND_CREATED",
      targetType: "Brand",
      targetId: brand.id,
      remarks: brand.name,
    });

    revalidatePath("/admin/brands");
    return { success: true, brand };
  } catch (error) {
    return handleActionError(error, "Failed to create brand.");
  }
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
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const slug = input.slug?.trim() ? slugify(input.slug) : input.name ? slugify(input.name) : undefined;

    const category = await prisma.category.update({
      where: { id },
      data: {
        name: input.name !== undefined ? input.name.trim() : undefined,
        slug,
        parentId: input.parentId !== undefined ? input.parentId : undefined,
        description: input.description !== undefined ? input.description?.trim() : undefined,
        imageUrl: input.imageUrl !== undefined ? input.imageUrl?.trim() : undefined,
        position: input.position !== undefined ? input.position : undefined,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "CATEGORY_UPDATED",
      targetType: "Category",
      targetId: id,
      remarks: category.name,
    });

    revalidatePath("/admin/categories");
    revalidateTag(PUBLIC_CATALOG_TAG);
    return { success: true, category };
  } catch (error) {
    return handleActionError(error, "Failed to update category.");
  }
}

export async function deleteCategoryAction(id: string) {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    await prisma.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "CATEGORY_DELETED",
      targetType: "Category",
      targetId: id,
    });

    revalidatePath("/admin/categories");
    revalidateTag(PUBLIC_CATALOG_TAG);
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete category.";
    return { success: false, error: message };
  }
}

export async function updateBrandAction(
  id: string,
  input: {
    name?: string;
    slug?: string;
    logoUrl?: string | null;
    description?: string | null;
  }
) {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const slug = input.slug?.trim() ? slugify(input.slug) : input.name ? slugify(input.name) : undefined;

    const brand = await prisma.brand.update({
      where: { id },
      data: {
        name: input.name !== undefined ? input.name.trim() : undefined,
        slug,
        logoUrl: input.logoUrl !== undefined ? input.logoUrl?.trim() : undefined,
        description: input.description !== undefined ? input.description?.trim() : undefined,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "BRAND_UPDATED",
      targetType: "Brand",
      targetId: id,
      remarks: brand.name,
    });

    revalidatePath("/admin/brands");
    return { success: true, brand };
  } catch (error) {
    return handleActionError(error, "Failed to update brand.");
  }
}

export async function deleteBrandAction(id: string) {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);
    await prisma.brand.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "BRAND_DELETED",
      targetType: "Brand",
      targetId: id,
    });

    revalidatePath("/admin/brands");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete brand.";
    return { success: false, error: message };
  }
}
