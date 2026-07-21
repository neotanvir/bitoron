import type { ProductStatus } from "@/lib/database";

/**
 * Row shape for the admin product list/table — a `Product` joined with the
 * denormalized fields the UI needs (brand/category name, default-variant SKU
 * and stock). Assembled in `queries.ts` from the repository interfaces; not a
 * persisted entity itself.
 */
export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  brandName: string | null;
  categoryName: string;
  status: ProductStatus;
  price: number;
  cost: number;
  profit: number;
  sku: string | null;
  stock: number | null;
  ratingAverage: number;
  ratingCount: number;
}

/** Full detail view: a `ProductListItem` plus fields only the detail/edit views need. */
export interface ProductDetail extends ProductListItem {
  description: string | null;
  compareAtPrice: number | null;
  brandId: string | null;
  categoryId: string;
  reorderLevel: number | null;
}

export interface BrandOption {
  id: string;
  name: string;
}

export interface CategoryOption {
  id: string;
  name: string;
}

/** A single image attached to the mock uploader — see `ProductImageUploader`. */
export interface ProductImageDraft {
  id: string;
  url: string;
  name: string;
}

/**
 * Values the reusable `ProductForm` edits. This is a UI-only shape, broader
 * than the current `Product`/`ProductVariant` domain models — see
 * `docs/changelog.md` (Product Management Foundation entry) for which fields
 * are not yet backed by a repository/Prisma column.
 */
export interface ProductFormValues {
  name: string;
  slug: string;
  sku: string;
  brandId: string;
  categoryId: string;
  costPrice: string;
  sellingPrice: string;
  status: ProductStatus;
  stock: string;
  description: string;
  images: ProductImageDraft[];
  /** Not part of the `Product` model yet — see changelog / future Prisma note. */
  seoTitle: string;
  /** Not part of the `Product` model yet — see changelog / future Prisma note. */
  seoDescription: string;
}

export const EMPTY_PRODUCT_FORM_VALUES: ProductFormValues = {
  name: "",
  slug: "",
  sku: "",
  brandId: "",
  categoryId: "",
  costPrice: "",
  sellingPrice: "",
  status: "DRAFT",
  stock: "",
  description: "",
  images: [],
  seoTitle: "",
  seoDescription: "",
};
