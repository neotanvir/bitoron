import {
  PrismaBrandRepository,
  PrismaCategoryRepository,
  PrismaProductRepository,
  PrismaProductVariantRepository,
} from "@/lib/repositories/prisma";
import type { ProductQuery } from "@/lib/repositories";
import type { Brand, Category, ID, Product, ProductVariant } from "@/lib/database";
import type { CreateInput, UpdateInput } from "@/lib/repositories/base";

export class CatalogService {
  private brandRepo = new PrismaBrandRepository();
  private categoryRepo = new PrismaCategoryRepository();
  private productRepo = new PrismaProductRepository();
  private variantRepo = new PrismaProductVariantRepository();

  // Brands
  async getBrandById(id: ID): Promise<Brand | null> {
    return this.brandRepo.findById(id);
  }

  async getBrandBySlug(slug: string): Promise<Brand | null> {
    return this.brandRepo.findBySlug(slug);
  }

  async getAllBrands(): Promise<Brand[]> {
    const res = await this.brandRepo.findMany({ pagination: { page: 1, pageSize: 100 } });
    return res.items;
  }

  async createBrand(input: CreateInput<Brand>): Promise<Brand> {
    return this.brandRepo.create(input);
  }

  async updateBrand(id: ID, input: UpdateInput<Brand>): Promise<Brand> {
    return this.brandRepo.update(id, input);
  }

  // Categories
  async getCategoryById(id: ID): Promise<Category | null> {
    return this.categoryRepo.findById(id);
  }

  async getCategoryBySlug(slug: string): Promise<Category | null> {
    return this.categoryRepo.findBySlug(slug);
  }

  async getAllCategories(): Promise<Category[]> {
    const res = await this.categoryRepo.findMany({ pagination: { page: 1, pageSize: 100 } });
    return res.items;
  }

  async getChildCategories(parentId: ID | null): Promise<Category[]> {
    return this.categoryRepo.listChildren(parentId);
  }

  async createCategory(input: CreateInput<Category>): Promise<Category> {
    return this.categoryRepo.create(input);
  }

  async updateCategory(id: ID, input: UpdateInput<Category>): Promise<Category> {
    return this.categoryRepo.update(id, input);
  }

  // Products
  async getProductById(id: ID): Promise<Product | null> {
    return this.productRepo.findById(id);
  }

  async getProductBySlug(slug: string): Promise<Product | null> {
    return this.productRepo.findBySlug(slug);
  }

  async queryProducts(params: ProductQuery) {
    return this.productRepo.query(params);
  }

  async createProduct(input: CreateInput<Product>): Promise<Product> {
    return this.productRepo.create(input);
  }

  async updateProduct(id: ID, input: UpdateInput<Product>): Promise<Product> {
    return this.productRepo.update(id, input);
  }

  // Variants
  async getVariantsByProduct(productId: ID): Promise<ProductVariant[]> {
    return this.variantRepo.listByProduct(productId);
  }
}

export const catalogService = new CatalogService();
