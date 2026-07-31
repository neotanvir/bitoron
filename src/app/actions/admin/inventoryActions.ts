"use server";

import { inventoryService } from "@/lib/services/inventoryService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";

export async function adjustInventoryAction(input: {
  variantId: string;
  delta: number;
  reason: string;
}) {
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const result = await inventoryService.adjustStock(
    input.variantId,
    input.delta,
    input.reason,
    admin.id
  );

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "INVENTORY_ADJUSTED",
    targetType: "Inventory",
    targetId: result.id,
    remarks: `Delta: ${input.delta}, Reason: ${input.reason}`,
  });

  revalidatePath("/admin/products");
  return result;
}
