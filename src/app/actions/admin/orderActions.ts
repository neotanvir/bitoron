"use server";

import { OrderService } from "@/lib/services";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { eventBus } from "@/lib/events/eventBus";
import { requireRole } from "@/lib/auth/serverAuth";
import type { OrderStatus } from "@/lib/database";
import type { AdminOrder, AdminOrderStatus } from "@/lib/admin/store";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPrismaOrderToAdminOrder(o: any): AdminOrder {
  const addressStr = o.shippingAddress
    ? [
        o.shippingAddress.line1,
        o.shippingAddress.line2,
        o.shippingAddress.city,
        o.shippingAddress.district,
        o.shippingAddress.postcode,
      ]
        .filter(Boolean)
        .join(", ")
    : "No address provided";

  return {
    id: o.id,
    orderNumber: o.orderNumber,
    source: o.resellerId ? "RESELLER" : "WEBSITE",
    customerId: o.userId || null,
    customerName: o.shippingAddress?.fullName || o.user?.name || "Guest",
    phone: o.shippingAddress?.phone || o.user?.phone || "—",
    email: o.user?.email || undefined,
    address: addressStr,
    billingAddress: addressStr,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (o.items || []).map((i: any) => ({
      id: i.id,
      productId: i.productId || null,
      name: i.productName,
      sku: i.sku || i.productId || null,
      quantity: i.quantity,
      price: Number(i.unitPrice),
      discount: 0,
    })),
    shippingCharge: Number(o.shippingTotal || 0),
    // No courier is ever actually assigned yet (courier integration is out of
    // scope) — leave blank rather than claim a specific fake courier.
    courier: "",
    paymentMethod: "COD",
    paymentStatus: o.status === "DELIVERED" ? "PAID" : "PENDING",
    status: (o.status as AdminOrderStatus) || "PENDING",
    notes: o.couponId ? `Coupon: ${o.couponId}` : "",
    resellerId: o.resellerId || null,
    resellerName: o.reseller?.user?.name || o.reseller?.storeName || null,
    resellerCode: o.reseller?.referralNumber || o.reseller?.referralCode || null,
    createdAt: (o.createdAt || o.placedAt || new Date()).toISOString(),
    updatedAt: (o.updatedAt || new Date()).toISOString(),
  };
}

export async function getAdminOrdersAction(filter?: {
  resellerId?: string;
  customerId?: string;
  status?: string;
}): Promise<AdminOrder[]> {
  await requireRole(["ADMIN", "SUPER_ADMIN", "RESELLER", "CUSTOMER"]);

  const where: Record<string, unknown> = {};
  if (filter?.resellerId) where.resellerId = filter.resellerId;
  if (filter?.customerId) where.userId = filter.customerId;
  if (filter?.status) where.status = filter.status;

  const dbOrders = await prisma.order.findMany({
    where,
    include: {
      items: true,
      user: { select: { id: true, name: true, email: true, phone: true } },
      shippingAddress: true,
      reseller: { include: { user: { select: { name: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });

  return dbOrders.map(mapPrismaOrderToAdminOrder);
}

export async function updateOrderStatusAction(input: {
  orderId: string;
  newStatus: OrderStatus;
}) {
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const result = await OrderService.updateOrderStatus(input.orderId, input.newStatus, admin.id);

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "ORDER_STATUS_CHANGED",
    targetType: "Order",
    targetId: input.orderId,
    remarks: `Status changed to ${input.newStatus}`,
  });

  if (input.newStatus === "DELIVERED") {
    await eventBus.publish("ORDER_DELIVERED", { orderId: input.orderId }, admin.id);
  } else if (input.newStatus === "CANCELLED") {
    await eventBus.publish("ORDER_CANCELLED", { orderId: input.orderId }, admin.id);
  }

  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/reseller");
  return result.order;
}

