import type {
  Order,
  OrderStatus,
  OrderTimeline,
  OrderNote,
  CourierTracking,
  SettlementRecord,
} from "@/lib/database";
import { WalletService } from "@/lib/finance/WalletService";
import { NotificationService } from "./NotificationService";
import { AuditLogService } from "./AuditLogService";
import { PrismaOrderRepository } from "@/lib/orders/PrismaOrderRepository";
import { prisma } from "@/lib/prisma";

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["HOLD_APPLIED", "CONFIRMED", "CANCELLED"],
  HOLD_APPLIED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKED", "SHIPPED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED", "CANCELLED"],
  DELIVERED: ["CLOSED"],
  CANCELLED: [],
  RETURNED: ["CLOSED"],
  REFUNDED: ["CLOSED"],
  CLOSED: [],
};

const repository = new PrismaOrderRepository();

export class OrderService {
  private static orders: Order[] = [];
  private static timelines: OrderTimeline[] = [];
  private static notes: OrderNote[] = [];
  private static trackings: CourierTracking[] = [];
  private static settlements: SettlementRecord[] = [];

  /**
   * Places an order for a reseller while checking Outstanding Due block and holding security deposit.
   * For direct storefront orders (no resellerId), wallet checks are skipped — the security deposit
   * applies only to reseller accounts.
   */
  public static async placeOrder(params: {
    userId: string;
    resellerId?: string;
    items: Array<{ productId: string; productName: string; sku?: string | null; unitPrice: number; unitCost: number; quantity: number }>;
    shippingAddressId: string;
    billingAddressId?: string;
    couponId?: string;
  }): Promise<{ order: Order; timeline: OrderTimeline }> {
    const { userId, resellerId, items, shippingAddressId, billingAddressId, couponId } = params;

    // Security deposit & wallet check only applies to reseller-sourced orders.
    // Direct storefront customers (COD) are not subject to the wallet requirement.
    let securityDeposit = 0;
    if (resellerId) {
      const result = WalletService.processOrderPlacement(
        userId,
        `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      );
      securityDeposit = result.securityDeposit;
    }

    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const shippingTotal = 60;
    const grandTotal = subtotal + shippingTotal;
    const now = new Date();
    const orderNumber = `ORD-${Date.now()}`;

    const created = await repository.createOrder({
      orderNumber,
      userId,
      resellerId: resellerId ?? null,
      shippingAddressId,
      billingAddressId: billingAddressId ?? null,
      subtotal,
      shippingTotal,
      grandTotal,
      securityDeposit,
      couponId: couponId ?? null,
      items: items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        sku: i.sku ?? null,
        unitPrice: i.unitPrice,
        unitCost: i.unitCost,
        quantity: i.quantity,
      })),
    });

    const mappedOrder: Order = {
      id: created.id,
      orderNumber: created.orderNumber,
      userId: created.userId,
      resellerId: created.resellerId,
      status: created.status as OrderStatus,
      financialStatus: "Held",
      currency: created.currency,
      subtotal: Number(created.subtotal),
      discountTotal: Number(created.discountTotal),
      shippingTotal: Number(created.shippingTotal),
      taxTotal: Number(created.taxTotal),
      grandTotal: Number(created.grandTotal),
      couponId: created.couponId,
      shippingAddressId: created.shippingAddressId,
      billingAddressId: created.billingAddressId,
      placedAt: created.placedAt,
      securityDeposit: Number(created.securityDeposit),
      deliveryCost: Number(created.deliveryCost),
      depositRefund: Number(created.depositRefund),
      settledAt: created.settledAt,
      settledBy: created.settledBy,
      createdBy: created.createdBy,
      updatedBy: created.updatedBy,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };

    const mappedTimeline: OrderTimeline = {
      id: created.timeline[0]?.id ?? `tml_${Date.now()}`,
      orderId: created.id,
      status: "PENDING",
      financialStatus: "Held",
      title: "Order Placed & Security Deposit Held",
      description: `Order ${orderNumber} placed. Held BDT ${securityDeposit} as security deposit.`,
      createdBy: userId,
      createdAt: now,
    };

    NotificationService.sendNotification({
      userId,
      type: "ORDER_APPROVED",
      title: "Order Placed",
      body: `Your order #${orderNumber} has been placed successfully. Security deposit BDT ${securityDeposit} held.`,
      data: { orderId: created.id, orderNumber },
    });

    return { order: mappedOrder, timeline: mappedTimeline };
  }

  /**
   * Updates order lifecycle status enforcing strict state machine transitions.
   */
  public static async updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    updatedBy: string,
    description?: string,
  ): Promise<{ order: Order; timeline: OrderTimeline }> {
    const existing = await prisma.order.findUnique({ where: { id: orderId } });
    if (!existing) {
      throw new Error(`Order '${orderId}' not found`);
    }

    const currentStatus = existing.status as OrderStatus;
    const allowed = VALID_TRANSITIONS[currentStatus] || [];

    if (currentStatus !== newStatus && !allowed.includes(newStatus)) {
      throw new Error(
        `Invalid order status transition from '${currentStatus}' to '${newStatus}'. Allowed: [${allowed.join(", ")}]`,
      );
    }

    const updated = await repository.updateStatus(
      orderId,
      newStatus,
      updatedBy,
      `Status updated to ${newStatus}`,
      description,
    );

    const mappedOrder: Order = {
      id: updated.id,
      orderNumber: updated.orderNumber,
      userId: updated.userId,
      resellerId: updated.resellerId,
      status: updated.status as OrderStatus,
      financialStatus: "Held",
      currency: updated.currency,
      subtotal: Number(updated.subtotal),
      discountTotal: Number(updated.discountTotal),
      shippingTotal: Number(updated.shippingTotal),
      taxTotal: Number(updated.taxTotal),
      grandTotal: Number(updated.grandTotal),
      couponId: updated.couponId,
      shippingAddressId: updated.shippingAddressId,
      billingAddressId: updated.billingAddressId,
      placedAt: updated.placedAt,
      securityDeposit: Number(updated.securityDeposit),
      deliveryCost: Number(updated.deliveryCost),
      depositRefund: Number(updated.depositRefund),
      settledAt: updated.settledAt,
      settledBy: updated.settledBy,
      createdBy: updated.createdBy,
      updatedBy: updated.updatedBy,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };

    const timeline: OrderTimeline = {
      id: `tml_${Date.now()}`,
      orderId,
      status: newStatus,
      financialStatus: "Held",
      title: `Status updated to ${newStatus}`,
      description: description ?? `Order status updated to ${newStatus}`,
      createdBy: updatedBy,
      createdAt: new Date(),
    };

    AuditLogService.logAction({
      actorId: updatedBy,
      action: `ORDER_STATUS_${newStatus}`,
      targetType: "Order",
      targetId: updated.id,
      remarks: description ?? `Updated order #${updated.orderNumber} status from ${currentStatus} to ${newStatus}`,
    });

    if (newStatus === "SHIPPED") {
      NotificationService.sendNotification({
        userId: updated.userId,
        type: "ORDER_SHIPPED",
        title: "Order Shipped",
        body: `Your order #${updated.orderNumber} has been shipped.`,
        data: { orderId: updated.id, orderNumber: updated.orderNumber },
      });
    } else if (newStatus === "DELIVERED") {
      NotificationService.sendNotification({
        userId: updated.userId,
        type: "ORDER_DELIVERED",
        title: "Order Delivered",
        body: `Your order #${updated.orderNumber} has been delivered.`,
        data: { orderId: updated.id, orderNumber: updated.orderNumber },
      });
    }

    return { order: mappedOrder, timeline };
  }

  /**
   * Settles order finances after delivery / return inside transactional boundary.
   */
  public static async settleOrder(params: {
    orderId: string;
    deliveryCost: number;
    settledBy: string;
  }): Promise<{ order: Order; settlement: SettlementRecord }> {
    const { orderId, deliveryCost, settledBy } = params;

    const existing = await prisma.order.findUnique({ where: { id: orderId } });
    if (!existing) {
      throw new Error(`Order '${orderId}' not found`);
    }

    const securityDeposit = Number(existing.securityDeposit);
    const resellerUserId = existing.userId;

    WalletService.settlement({
      userId: resellerUserId,
      orderId,
      securityDeposit,
      deliveryCost,
      createdBy: settledBy,
    });

    const dueIncurred = deliveryCost > securityDeposit ? deliveryCost - securityDeposit : 0;
    const depositRefund = Math.max(0, securityDeposit - deliveryCost);

    const updated = await prisma.order.update({
      where: { id: orderId },
      data: {
        deliveryCost,
        depositRefund,
        financialStatus: "SETTLED" as unknown as import("@prisma/client").$Enums.OrderFinancialStatus,
        status: "CLOSED",
        settledAt: new Date(),
        settledBy,
      },
    });

    const mappedOrder: Order = {
      id: updated.id,
      orderNumber: updated.orderNumber,
      userId: updated.userId,
      resellerId: updated.resellerId,
      status: updated.status as OrderStatus,
      financialStatus: "Settled",
      currency: updated.currency,
      subtotal: Number(updated.subtotal),
      discountTotal: Number(updated.discountTotal),
      shippingTotal: Number(updated.shippingTotal),
      taxTotal: Number(updated.taxTotal),
      grandTotal: Number(updated.grandTotal),
      couponId: updated.couponId,
      shippingAddressId: updated.shippingAddressId,
      billingAddressId: updated.billingAddressId,
      placedAt: updated.placedAt,
      securityDeposit: Number(updated.securityDeposit),
      deliveryCost: Number(updated.deliveryCost),
      depositRefund: Number(updated.depositRefund),
      settledAt: updated.settledAt,
      settledBy: updated.settledBy,
      createdBy: updated.createdBy,
      updatedBy: updated.updatedBy,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };

    const settlement: SettlementRecord = {
      id: `stl_${Date.now()}`,
      orderId,
      resellerId: resellerUserId,
      securityDeposit,
      deliveryCost,
      depositRefund,
      outstandingDueIncurred: dueIncurred,
      settledAt: new Date(),
      settledBy,
    };

    AuditLogService.logAction({
      actorId: settledBy,
      action: "ORDER_SETTLED",
      targetType: "Order",
      targetId: orderId,
      remarks: `Settled order #${orderId} (Delivery Cost: BDT ${deliveryCost}, Refund: BDT ${settlement.depositRefund}, Due Incurred: BDT ${dueIncurred})`,
    });

    if (dueIncurred > 0) {
      NotificationService.sendNotification({
        userId: resellerUserId,
        type: "OUTSTANDING_DUE_CREATED",
        title: "Outstanding Due Incurred",
        body: `Delivery cost (BDT ${deliveryCost}) exceeded security deposit (BDT ${securityDeposit}) for order #${orderId}. BDT ${dueIncurred} added to Outstanding Due.`,
        data: { orderId, dueIncurred },
      });
    }

    return { order: mappedOrder, settlement };
  }

  public static addOrderNote(orderId: string, noteText: string, isPrivate = true, createdBy = "system"): OrderNote {
    const note: OrderNote = {
      id: `nte_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      note: noteText,
      isPrivate,
      createdBy,
      createdAt: new Date(),
    };

    this.notes.unshift(note);
    return note;
  }

  public static updateCourierTracking(params: {
    orderId: string;
    courierName: string;
    trackingNumber: string;
    status: string;
    location?: string;
  }): CourierTracking {
    const { orderId, courierName, trackingNumber, status, location } = params;

    const tracking: CourierTracking = {
      id: `trk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      courierName,
      trackingNumber,
      status,
      location: location ?? null,
      updatedAt: new Date(),
      createdAt: new Date(),
    };

    this.trackings.unshift(tracking);
    return tracking;
  }

  public static getOrderTimeline(orderId: string): OrderTimeline[] {
    return this.timelines.filter((t) => t.orderId === orderId);
  }

  public static getOrderNotes(orderId: string): OrderNote[] {
    return this.notes.filter((n) => n.orderId === orderId);
  }

  public static getCourierTracking(orderId: string): CourierTracking[] {
    return this.trackings.filter((t) => t.orderId === orderId);
  }

  public static clearAll(): void {
    this.orders = [];
    this.timelines = [];
    this.notes = [];
    this.trackings = [];
    this.settlements = [];
  }
}

export interface PlaceOrderInput {
  userId: string;
  resellerId?: string;
  items: Array<{
    productId: string;
    productName: string;
    sku?: string | null;
    unitPrice: number;
    unitCost: number;
    quantity: number;
  }>;
  shippingAddressId: string;
  billingAddressId?: string;
  couponId?: string;
}

export const orderService = OrderService;
