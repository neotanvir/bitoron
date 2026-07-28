import { prisma } from "@/lib/prisma";
import type {
  Brand,
  Category,
  ID,
  Product,
  ProductStatus,
  ProductVariant,
} from "@/lib/database";
import type {
  BrandRepository,
  CategoryRepository,
  ProductQuery,
  ProductRepository,
  ProductVariantRepository,
} from "../catalog";
import type { CreateInput, PaginatedResult, UpdateInput } from "../base";
import type { Brand as PrismaBrand, Category as PrismaCategory, ProductVariant as PrismaVariant } from "@prisma/client";

// Helper transformers: Prisma Decimal -> Money (number)
function mapPrismaBrand(b: PrismaBrand): Brand {
  return {
    id: b.id,
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl,
    description: b.description,
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
}

function mapPrismaCategory(c: PrismaCategory): Category {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId,
    description: c.description,
    imageUrl: c.imageUrl,
    position: c.position,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function mapPrismaVariant(v: PrismaVariant): ProductVariant {
  return {
    id: v.id,
    productId: v.productId,
    sku: v.sku,
    name: v.name,
    attributes: (v.attributes as Record<string, string>) || {},
    price: v.price ? Number(v.price) : null,
    compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
    cost: v.cost ? Number(v.cost) : null,
    position: v.position,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Prisma Brand Repository
// ---------------------------------------------------------------------------
export class PrismaBrandRepository implements BrandRepository {
  async findById(id: ID): Promise<Brand | null> {
    const item = await prisma.brand.findUnique({ where: { id } });
    return item ? mapPrismaBrand(item) : null;
  }

  async findBySlug(slug: string): Promise<Brand | null> {
    const item = await prisma.brand.findUnique({ where: { slug } });
    return item ? mapPrismaBrand(item) : null;
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Brand>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.brand.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { name: "asc" },
      }),
      prisma.brand.count(),
    ]);

    return {
      items: items.map(mapPrismaBrand),
      total,
      page,
      pageSize,
    };
  }

  async create(input: CreateInput<Brand>): Promise<Brand> {
    const item = await prisma.brand.create({
      data: {
        name: input.name,
        slug: input.slug,
        logoUrl: input.logoUrl,
        description: input.description,
      },
    });
    return mapPrismaBrand(item);
  }

  async update(id: ID, input: UpdateInput<Brand>): Promise<Brand> {
    const item = await prisma.brand.update({
      where: { id },
      data: input,
    });
    return mapPrismaBrand(item);
  }

  async delete(id: ID): Promise<void> {
    await prisma.brand.delete({ where: { id } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Category Repository
// ---------------------------------------------------------------------------
export class PrismaCategoryRepository implements CategoryRepository {
  async findById(id: ID): Promise<Category | null> {
    const item = await prisma.category.findUnique({ where: { id } });
    return item ? mapPrismaCategory(item) : null;
  }

  async findBySlug(slug: string): Promise<Category | null> {
    const item = await prisma.category.findUnique({ where: { slug } });
    return item ? mapPrismaCategory(item) : null;
  }

  async listChildren(parentId: ID | null): Promise<Category[]> {
    const items = await prisma.category.findMany({
      where: { parentId },
      orderBy: { position: "asc" },
    });
    return items.map(mapPrismaCategory);
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Category>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 50;

    const [items, total] = await Promise.all([
      prisma.category.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { position: "asc" },
      }),
      prisma.category.count(),
    ]);

    return {
      items: items.map(mapPrismaCategory),
      total,
      page,
      pageSize,
    };
  }

  async create(input: CreateInput<Category>): Promise<Category> {
    const item = await prisma.category.create({
      data: {
        name: input.name,
        slug: input.slug,
        parentId: input.parentId,
        description: input.description,
        imageUrl: input.imageUrl,
        position: input.position ?? 0,
      },
    });
    return mapPrismaCategory(item);
  }

  async update(id: ID, input: UpdateInput<Category>): Promise<Category> {
    const item = await prisma.category.update({
      where: { id },
      data: input,
    });
    return mapPrismaCategory(item);
  }

  async delete(id: ID): Promise<void> {
    await prisma.category.delete({ where: { id } });
  }
}



// ---------------------------------------------------------------------------
// Prisma Product Variant Repository
// ---------------------------------------------------------------------------
export class PrismaProductVariantRepository implements ProductVariantRepository {
  async findById(id: ID): Promise<ProductVariant | null> {
    const item = await prisma.productVariant.findUnique({ where: { id } });
    return item ? mapPrismaVariant(item) : null;
  }

  async findBySku(sku: string): Promise<ProductVariant | null> {
    const item = await prisma.productVariant.findUnique({ where: { sku } });
    return item ? mapPrismaVariant(item) : null;
  }

  async listByProduct(productId: ID): Promise<ProductVariant[]> {
    const items = await prisma.productVariant.findMany({
      where: { productId },
      orderBy: { position: "asc" },
    });
    return items.map(mapPrismaVariant);
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<ProductVariant>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 50;

    const [items, total] = await Promise.all([
      prisma.productVariant.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { position: "asc" },
      }),
      prisma.productVariant.count(),
    ]);

    return {
      items: items.map(mapPrismaVariant),
      total,
      page,
      pageSize,
    };
  }

  async create(input: CreateInput<ProductVariant>): Promise<ProductVariant> {
    const item = await prisma.productVariant.create({
      data: {
        productId: input.productId,
        sku: input.sku,
        name: input.name,
        attributes: input.attributes,
        price: input.price,
        compareAtPrice: input.compareAtPrice,
        cost: input.cost,
        position: input.position ?? 0,
      },
    });
    return mapPrismaVariant(item);
  }

  async update(id: ID, input: UpdateInput<ProductVariant>): Promise<ProductVariant> {
    const item = await prisma.productVariant.update({
      where: { id },
      data: input,
    });
    return mapPrismaVariant(item);
  }

  async delete(id: ID): Promise<void> {
    await prisma.productVariant.delete({ where: { id } });
  }
}
