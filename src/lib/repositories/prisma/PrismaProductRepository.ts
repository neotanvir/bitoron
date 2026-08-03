import type { Product } from "@/lib/database";
import type { ProductQuery, ProductRepository } from "../catalog";
import type { CreateInput, PaginatedResult, Pagination } from "../base";
import { prisma } from "@/lib/prisma";

export class PrismaProductRepository implements ProductRepository {
  private mockProducts: Map<string, Product> = new Map();

  private isLiveDbConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL);
  }

  public async findById(id: string): Promise<Product | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.product.findFirst({ where: { id, deletedAt: null } });
      return record ? this.mapProduct(record) : null;
    }
    const p = this.mockProducts.get(id);
    return p && !p.deletedAt ? p : null;
  }

  public async findBySlug(slug: string): Promise<Product | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.product.findFirst({ where: { slug, deletedAt: null } });
      return record ? this.mapProduct(record) : null;
    }
    return Array.from(this.mockProducts.values()).find((p) => p.slug === slug && !p.deletedAt) ?? null;
  }

  public async query(params: ProductQuery): Promise<PaginatedResult<Product>> {
    const page = params.pagination?.page ?? 1;
    const pageSize = params.pagination?.pageSize ?? 20;

    if (this.isLiveDbConfigured()) {
      const where: Record<string, unknown> = { deletedAt: null };
      if (params.categoryId) where.categoryId = params.categoryId;
      if (params.brandId) where.brandId = params.brandId;
      if (params.status) where.status = params.status;
      if (params.search) where.name = { contains: params.search, mode: "insensitive" };

      const [records, total] = await Promise.all([
        prisma.product.findMany({ where, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.product.count({ where }),
      ]);
      return { items: records.map(this.mapProduct), total, page, pageSize };
    }

    let filtered = Array.from(this.mockProducts.values()).filter((p) => !p.deletedAt);
    if (params.categoryId) filtered = filtered.filter((p) => p.categoryId === params.categoryId);
    if (params.brandId) filtered = filtered.filter((p) => p.brandId === params.brandId);
    if (params.status) filtered = filtered.filter((p) => p.status === params.status);
    if (params.search) filtered = filtered.filter((p) => p.name.toLowerCase().includes(params.search!.toLowerCase()));

    const items = filtered.slice((page - 1) * pageSize, page * pageSize);
    return { items, total: filtered.length, page, pageSize };
  }

  public async refreshRating(productId: string): Promise<void> {
    if (this.isLiveDbConfigured()) {
      const aggregate = await prisma.review.aggregate({
        where: { productId, status: "PUBLISHED" },
        _avg: { rating: true },
        _count: { rating: true },
      });
      await prisma.product.update({
        where: { id: productId },
        data: {
          ratingAverage: aggregate._avg.rating ?? 0,
          ratingCount: aggregate._count.rating ?? 0,
        },
      });
    }
  }

  public async findMany(params?: { pagination?: Pagination }): Promise<PaginatedResult<Product>> {
    return this.query({ pagination: params?.pagination });
  }

  public async create(input: CreateInput<Product>): Promise<Product> {
    const id = (input as Partial<Product>).id ?? `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date();
    const fullProduct: Product = {
      id,
      name: input.name,
      slug: input.slug,
      description: input.description ?? null,
      brandId: input.brandId ?? null,
      categoryId: input.categoryId,
      status: input.status ?? "ACTIVE",
      price: input.price,
      minSellingPrice: input.minSellingPrice ?? input.price,
      basePrice: input.basePrice ?? input.cost,
      compareAtPrice: input.compareAtPrice ?? null,
      cost: input.cost,
      ratingAverage: input.ratingAverage ?? 0,
      ratingCount: input.ratingCount ?? 0,
      publishedAt: input.publishedAt ?? null,
      createdAt: now,
      updatedAt: now,
    };

    if (this.isLiveDbConfigured()) {
      const record = await prisma.product.create({
        data: {
          id: fullProduct.id,
          name: fullProduct.name,
          slug: fullProduct.slug,
          description: fullProduct.description,
          brandId: fullProduct.brandId,
          categoryId: fullProduct.categoryId,
          status: fullProduct.status as unknown as import("@prisma/client").$Enums.ProductStatus,
          price: fullProduct.price,
          compareAtPrice: fullProduct.compareAtPrice,
          cost: fullProduct.cost,
          ratingAverage: fullProduct.ratingAverage,
          ratingCount: fullProduct.ratingCount,
          publishedAt: fullProduct.publishedAt,
          createdBy: fullProduct.createdBy,
        },
      });
      return this.mapProduct(record);
    }
    this.mockProducts.set(fullProduct.id, fullProduct);
    return fullProduct;
  }

  public async update(id: string, input: Partial<Product>): Promise<Product> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.product.update({
        where: { id },
        data: {
          name: input.name,
          slug: input.slug,
          price: input.price,
          cost: input.cost,
          status: input.status ? (input.status as unknown as import("@prisma/client").$Enums.ProductStatus) : undefined,
          updatedBy: input.updatedBy,
        },
      });
      return this.mapProduct(record);
    }
    const existing = this.mockProducts.get(id);
    if (!existing) throw new Error(`Product '${id}' not found`);
    const updated = { ...existing, ...input, updatedAt: new Date() };
    this.mockProducts.set(id, updated);
    return updated;
  }

  public async softDelete(id: string, deletedBy?: string): Promise<void> {
    if (this.isLiveDbConfigured()) {
      await prisma.product.update({
        where: { id },
        data: { deletedAt: new Date(), updatedBy: deletedBy },
      });
      return;
    }
    const existing = this.mockProducts.get(id);
    if (existing) {
      existing.deletedAt = new Date();
      existing.updatedBy = deletedBy;
      this.mockProducts.set(id, existing);
    }
  }

  public async delete(id: string): Promise<void> {
    return this.softDelete(id);
  }

  private mapProduct(record: unknown): Product {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      description: r.description ? String(r.description) : null,
      brandId: r.brandId ? String(r.brandId) : null,
      categoryId: String(r.categoryId),
      status: r.status as Product["status"],
      price: Number(r.price),
      minSellingPrice: Number(r.minSellingPrice ?? r.price),
      basePrice: Number(r.basePrice ?? r.cost),
      compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
      cost: Number(r.cost),
      ratingAverage: Number(r.ratingAverage || 0),
      ratingCount: Number(r.ratingCount || 0),
      publishedAt: r.publishedAt ? new Date(r.publishedAt as string | number | Date) : null,
      deletedAt: r.deletedAt ? new Date(r.deletedAt as string | number | Date) : null,
      createdBy: r.createdBy ? String(r.createdBy) : null,
      updatedBy: r.updatedBy ? String(r.updatedBy) : null,
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }
}
