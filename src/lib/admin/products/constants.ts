import { PRODUCT_STATUSES, type ProductStatus } from "@/lib/database";

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  ARCHIVED: "Archived",
  OUT_OF_STOCK: "Out of stock",
};

export const PRODUCT_STATUS_OPTIONS: { value: ProductStatus; label: string }[] =
  PRODUCT_STATUSES.map((value) => ({ value, label: PRODUCT_STATUS_LABELS[value] }));
