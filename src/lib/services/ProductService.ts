import type { Product } from "@/lib/database";

export class ProductService {
  private static products: Product[] = [];

  public static createProduct(data: Omit<Product, "id" | "deletedAt" | "createdAt" | "updatedAt">): Product {
    const now = new Date();
    const product: Product = {
      ...data,
      id: `prd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.products.unshift(product);
    return product;
  }

  public static getActiveProducts(): Product[] {
    return this.products.filter((p) => p.deletedAt === null && p.status === "ACTIVE");
  }

  public static getAllProducts(includeDeleted = false): Product[] {
    if (includeDeleted) return [...this.products];
    return this.products.filter((p) => p.deletedAt === null);
  }

  public static softDeleteProduct(productId: string, deletedBy: string): boolean {
    const product = this.products.find((p) => p.id === productId);
    if (product) {
      product.deletedAt = new Date();
      product.updatedBy = deletedBy;
      product.updatedAt = new Date();
      return true;
    }
    return false;
  }

  public static restoreProduct(productId: string): boolean {
    const product = this.products.find((p) => p.id === productId);
    if (product && product.deletedAt !== null) {
      product.deletedAt = null;
      product.updatedAt = new Date();
      return true;
    }
    return false;
  }

  public static clearAll(): void {
    this.products = [];
  }
}
