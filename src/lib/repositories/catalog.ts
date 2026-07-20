import type {
  Brand,
  Category,
  ID,
  Inventory,
  Product,
  ProductStatus,
  ProductVariant,
} from "@/lib/database";
import type { PaginatedResult, Pagination, Repository } from "./base";

export interface BrandRepository extends Repository<Brand> {
  findBySlug(slug: string): Promise<Brand | null>;
}

export interface CategoryRepository extends Repository<Category> {
  findBySlug(slug: string): Promise<Category | null>;
  listChildren(parentId: ID | null): Promise<Category[]>;
}

export interface ProductQuery {
  categoryId?: ID;
  brandId?: ID;
  status?: ProductStatus;
  search?: string;
  pagination?: Pagination;
}

export interface ProductRepository extends Repository<Product> {
  findBySlug(slug: string): Promise<Product | null>;
  query(params: ProductQuery): Promise<PaginatedResult<Product>>;
  /** Recomputes and stores the denormalized rating summary from reviews. */
  refreshRating(productId: ID): Promise<void>;
}

export interface ProductVariantRepository extends Repository<ProductVariant> {
  findBySku(sku: string): Promise<ProductVariant | null>;
  listByProduct(productId: ID): Promise<ProductVariant[]>;
}

export interface InventoryRepository extends Repository<Inventory> {
  findByVariant(variantId: ID): Promise<Inventory | null>;
  /** Adjusts on-hand quantity by a signed delta. */
  adjustQuantity(variantId: ID, delta: number): Promise<Inventory>;
  /** Reserves/releases stock for open orders (signed delta on `reserved`). */
  adjustReserved(variantId: ID, delta: number): Promise<Inventory>;
}
