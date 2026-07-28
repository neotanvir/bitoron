"use server";

import { inventoryService } from "@/lib/services/inventoryService";
import { auditService } from "@/lib/services/auditService";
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

  await auditService.logEvent({
    userId: input.actorId ?? null,
    action: "INVENTORY_ADJUSTED",
    entityType: "Inventory",
    entityId: result.id,
    details: { delta: input.delta, reason: input.reason, quantityAfter: result.quantity },
  });

  revalidatePath("/admin/products");
  return result;
}
