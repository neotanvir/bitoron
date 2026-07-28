"use server";

import { orderService } from "@/lib/services/orderService";
import { auditService } from "@/lib/services/auditService";
import { eventBus } from "@/lib/events/eventBus";
import type { OrderStatus } from "@/lib/database";
import { revalidatePath } from "next/cache";

export async function updateOrderStatusAction(input: {
  orderId: string;
  newStatus: OrderStatus;
  actorId?: string | null;
}) {
  const updatedOrder = await orderService.updateOrderStatus(input.orderId, input.newStatus);

  await auditService.logEvent({
    userId: input.actorId ?? null,
    action: "ORDER_STATUS_CHANGED",
    entityType: "Order",
    entityId: input.orderId,
    details: { newStatus: input.newStatus, orderNumber: updatedOrder.orderNumber },
  });

  if (input.newStatus === "DELIVERED") {
    await eventBus.publish("ORDER_DELIVERED", { orderId: input.orderId }, input.actorId);
  } else if (input.newStatus === "CANCELLED") {
    await eventBus.publish("ORDER_CANCELLED", { orderId: input.orderId }, input.actorId);
  }

  revalidatePath("/admin/orders");
  return updatedOrder;
}
