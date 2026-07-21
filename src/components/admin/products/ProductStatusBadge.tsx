import Badge, { statusTone } from "@/components/admin/Badge";
import { PRODUCT_STATUS_LABELS } from "@/lib/admin/products";
import type { ProductStatus } from "@/lib/database";

interface ProductStatusBadgeProps {
  status: ProductStatus;
}

export default function ProductStatusBadge({ status }: ProductStatusBadgeProps) {
  return <Badge tone={statusTone(status)}>{PRODUCT_STATUS_LABELS[status]}</Badge>;
}
