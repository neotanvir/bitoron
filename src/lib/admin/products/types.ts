import type { ProductStatus } from "@/lib/database";

/**
 * Row shape for the admin product list/table — the denormalized fields the UI
 * needs (brand/category name, SKU, stock), assembled from the admin store in
 * `ProductsManager`. Not a persisted entity itself.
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
  compareAtPrice: string;
  status: ProductStatus;
  stock: string;
  reorderLevel: string;
  description: string;
  images: ProductImageDraft[];
  seoTitle: string;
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
  compareAtPrice: "",
  status: "DRAFT",
  stock: "",
  reorderLevel: "",
  description: "",
  images: [],
  seoTitle: "",
  seoDescription: "",
};
