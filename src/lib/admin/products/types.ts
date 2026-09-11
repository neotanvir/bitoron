import type { ProductStatus } from "@/lib/database";
import type { StockStatus } from "@/lib/admin/inventory";

/**
 * Row shape for the admin product list/table — the denormalized fields the UI
 * needs (brand/category name, SKU, stock), assembled from the admin store in
 * `ProductsManager`. Not a persisted entity itself.
 *
 * `available` and `stockStatus` are derived here (via the shared inventory
 * helpers) so the table never recomputes them.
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
  reservedStock: number;
  reorderLevel: number;
  /** Derived: stock − reservedStock. */
  available: number;
  /** Derived stock status (In/Low/Out). */
  stockStatus: StockStatus;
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
  /** Links to the provider-agnostic MediaAsset row, when uploaded through the media layer. */
  mediaAssetId?: string;
}

/**
 * Values the reusable `ProductForm` edits. This is a UI-only shape, broader
 * than the current `Product`/`ProductVariant` domain models — see
 * `docs/changelog.md` (Product Management Foundation entry) for which fields
 * are not yet backed by a repository/Prisma column.
 *
 * All numeric/physical fields are kept as strings so empty inputs aren't
 * coerced to 0; the mappers in `formMapping.ts` parse them back to numbers.
 * Tags are edited as a comma-separated string and split on save.
 */
import type { ProductAttribute, ProductType, ProductVariant } from "@/lib/admin/store";
import type { ManualHomepageSection } from "@/lib/homepage/productPlacement";

/** One rail's membership state in the product form. Priority is a string so an emptied input isn't coerced to 0. */
export interface HomepagePlacementFormValue {
  section: ManualHomepageSection;
  enabled: boolean;
  priority: string;
}

export interface ProductFormValues {
  name: string;
  slug: string;
  sku: string;
  barcode: string;
  brandId: string;
  categoryId: string;
  productType: ProductType;
  attributes: ProductAttribute[];
  variants: ProductVariant[];
  costPrice: string;
  minSellingPrice: string;
  sellingPrice: string;
  /** What Bitoron charges a reseller for this product. Empty string → falls back to costPrice at read time. */
  resellerPrice: string;
  isAvailableForCustomers: boolean;
  isAvailableForResellers: boolean;
  compareAtPrice: string;
  status: ProductStatus;
  stock: string;
  reservedStock: string;
  reorderLevel: string;
  weight: string;
  length: string;
  width: string;
  height: string;
  tags: string;
  description: string;
  images: ProductImageDraft[];
  seoTitle: string;
  seoDescription: string;
  /** Homepage rail membership + per-rail priority, edited in the Homepage Placement section. */
  homepagePlacements: HomepagePlacementFormValue[];
}

export const EMPTY_PRODUCT_FORM_VALUES: ProductFormValues = {
  name: "",
  slug: "",
  sku: "",
  barcode: "",
  brandId: "",
  categoryId: "",
  productType: "SIMPLE",
  attributes: [],
  variants: [],
  costPrice: "",
  minSellingPrice: "",
  sellingPrice: "",
  resellerPrice: "",
  isAvailableForCustomers: true,
  isAvailableForResellers: true,
  compareAtPrice: "",
  status: "DRAFT",
  stock: "",
  reservedStock: "",
  reorderLevel: "",
  weight: "",
  length: "",
  width: "",
  height: "",
  tags: "",
  description: "",
  images: [],
  seoTitle: "",
  seoDescription: "",
  homepagePlacements: [
    { section: "TRENDING", enabled: false, priority: "1" },
    { section: "FEATURED", enabled: false, priority: "1" },
    { section: "BEST_SELLING", enabled: false, priority: "1" },
  ],
};
