import type { Product, ProductStatus } from "@/lib/database";
import { catalogProductById, primaryImageFor } from "@/data/catalog";
import { getAdminRepositories, type AdminRepositories } from "../mockRepositories";
import type {
  BrandOption,
  CategoryOption,
  ProductDetail,
  ProductFormValues,
  ProductListItem,
} from "./types";

/**
 * View-model layer for the admin Product Management module. Every function
 * here composes the repository interfaces from `@/lib/repositories` (via
 * `getAdminRepositories()`) — no direct access to mock arrays, so swapping in
 * a Prisma-backed `AdminRepositories` later requires no changes here.
 */

export interface AdminProductListParams {
  page: number;
  pageSize: number;
  search?: string;
  status?: ProductStatus;
  categoryId?: string;
  brandId?: string;
}

export interface AdminProductListResult {
  items: ProductListItem[];
  total: number;
  page: number;
  pageSize: number;
}

async function toListItem(
  product: Product,
  brandName: Map<string, string>,
  categoryName: Map<string, string>,
  repos: AdminRepositories,
): Promise<ProductListItem> {
  const variants = await repos.productVariants.listByProduct(product.id);
  const variant = variants[0] ?? null;
  const inventory = variant ? await repos.inventory.findByVariant(variant.id) : null;

  const seed = catalogProductById(product.id);

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    imageUrl: seed ? primaryImageFor(seed) : null,
    brandName: product.brandId ? (brandName.get(product.brandId) ?? null) : null,
    categoryName: categoryName.get(product.categoryId) ?? "—",
    status: product.status,
    price: product.price,
    cost: product.cost,
    profit: product.price - product.cost,
    sku: variant?.sku ?? null,
    stock: inventory?.quantity ?? null,
    ratingAverage: product.ratingAverage,
    ratingCount: product.ratingCount,
  };
}

async function nameMaps(repos: AdminRepositories) {
  const [brands, categories] = await Promise.all([
    repos.brands.findMany({ pagination: { page: 1, pageSize: 200 } }),
    repos.categories.findMany({ pagination: { page: 1, pageSize: 200 } }),
  ]);
  return {
    brandName: new Map(brands.items.map((b) => [b.id, b.name])),
    categoryName: new Map(categories.items.map((c) => [c.id, c.name])),
  };
}

export async function getAdminProductList(
  params: AdminProductListParams,
): Promise<AdminProductListResult> {
  const repos = getAdminRepositories();
  const { brandName, categoryName } = await nameMaps(repos);

  const result = await repos.products.query({
    pagination: { page: params.page, pageSize: params.pageSize },
    search: params.search,
    status: params.status,
    categoryId: params.categoryId,
    brandId: params.brandId,
  });

  const items = await Promise.all(
    result.items.map((product) => toListItem(product, brandName, categoryName, repos)),
  );

  return { items, total: result.total, page: result.page, pageSize: result.pageSize };
}

export async function getAdminProductDetail(id: string): Promise<ProductDetail | null> {
  const repos = getAdminRepositories();
  const product = await repos.products.findById(id);
  if (!product) return null;

  const { brandName, categoryName } = await nameMaps(repos);
  const listItem = await toListItem(product, brandName, categoryName, repos);

  const variants = await repos.productVariants.listByProduct(product.id);
  const variant = variants[0] ?? null;
  const inventory = variant ? await repos.inventory.findByVariant(variant.id) : null;

  return {
    ...listItem,
    description: product.description,
    compareAtPrice: product.compareAtPrice,
    brandId: product.brandId,
    categoryId: product.categoryId,
    reorderLevel: inventory?.reorderLevel ?? null,
  };
}

export async function getBrandOptions(): Promise<BrandOption[]> {
  const repos = getAdminRepositories();
  const result = await repos.brands.findMany({ pagination: { page: 1, pageSize: 200 } });
  return result.items.map((brand) => ({ id: brand.id, name: brand.name }));
}

export async function getCategoryOptions(): Promise<CategoryOption[]> {
  const repos = getAdminRepositories();
  const result = await repos.categories.findMany({ pagination: { page: 1, pageSize: 200 } });
  return result.items.map((category) => ({ id: category.id, name: category.name }));
}

/** Maps a fetched `ProductDetail` to the shape the reusable `ProductForm` edits. */
export function productDetailToFormValues(detail: ProductDetail): ProductFormValues {
  return {
    name: detail.name,
    slug: detail.slug,
    sku: detail.sku ?? "",
    brandId: detail.brandId ?? "",
    categoryId: detail.categoryId,
    costPrice: String(detail.cost),
    sellingPrice: String(detail.price),
    status: detail.status,
    stock: detail.stock !== null ? String(detail.stock) : "",
    description: detail.description ?? "",
    images: [],
    seoTitle: "",
    seoDescription: "",
  };
}
