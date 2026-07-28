"use server";

import { inventoryService } from "@/lib/services/inventoryService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { revalidatePath } from "next/cache";

export async function adjustInventoryAction(input: {
  variantId: string;
  delta: number;
  reason: string;
  actorId?: string | null;
}) {
  const result = await inventoryService.adjustStock(
    input.variantId,
    input.delta,
    input.reason,
    input.actorId ?? undefined
  );

  await AuditLogService.logAction({
    actorId: input.actorId ?? "ADMIN",
    action: "INVENTORY_ADJUSTED",
    targetType: "Inventory",
    targetId: result.id,
    remarks: `Delta: ${input.delta}, Reason: ${input.reason}`,
  });

  revalidatePath("/admin/products");
  return result;
}
