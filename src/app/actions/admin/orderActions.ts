"use server";

import { OrderService } from "@/lib/services";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { eventBus } from "@/lib/events/eventBus";
import type { OrderStatus } from "@/lib/database";
import { revalidatePath } from "next/cache";

export async function updateOrderStatusAction(input: {
  orderId: string;
  newStatus: OrderStatus;
  actorId?: string | null;
}) {
  const result = OrderService.updateOrderStatus(input.orderId, input.newStatus, input.actorId ?? "ADMIN");

  if (input.actorId) {
    await AuditLogService.logAction({
      actorId: input.actorId,
      action: "ORDER_STATUS_CHANGED",
      targetType: "Order",
      targetId: input.orderId,
      remarks: `Status changed to ${input.newStatus}`,
    });
  }

  if (input.newStatus === "DELIVERED") {
    await eventBus.publish("ORDER_DELIVERED", { orderId: input.orderId }, input.actorId);
  } else if (input.newStatus === "CANCELLED") {
    await eventBus.publish("ORDER_CANCELLED", { orderId: input.orderId }, input.actorId);
  }

  revalidatePath("/admin/orders");
  return result.order;
}
