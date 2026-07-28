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

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["HOLD_APPLIED", "CANCELLED"],
  HOLD_APPLIED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKED", "CANCELLED"],
  PACKED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED", "CANCELLED"],
  DELIVERED: ["CLOSED"],
  CANCELLED: [],
  RETURNED: ["CLOSED"],
  REFUNDED: ["CLOSED"],
  CLOSED: [],
};

export class OrderService {
  private static orders: Order[] = [];
  private static timelines: OrderTimeline[] = [];
  private static notes: OrderNote[] = [];
  private static trackings: CourierTracking[] = [];
  private static settlements: SettlementRecord[] = [];

  /**
   * Places an order for a reseller while checking Outstanding Due block and holding security deposit.
   */
  public static placeOrder(params: {
    userId: string;
    resellerId?: string;
    items: Array<{ productId: string; productName: string; unitPrice: number; unitCost: number; quantity: number }>;
    shippingAddressId: string;
    billingAddressId?: string;
    couponId?: string;
  }): { order: Order; timeline: OrderTimeline } {
    const { userId, resellerId, items, shippingAddressId, billingAddressId, couponId } = params;

    const { securityDeposit } = WalletService.processOrderPlacement(
      userId,
      `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    );

    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const shippingTotal = 60;
    const grandTotal = subtotal + shippingTotal;
    const now = new Date();

    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const orderNumber = `ORD-${Date.now()}`;

    const order: Order = {
      id: orderId,
      orderNumber,
      userId,
      resellerId: resellerId ?? null,
      status: "HOLD_APPLIED",
      financialStatus: "Held",
      currency: "BDT",
      subtotal,
      discountTotal: 0,
      shippingTotal,
      taxTotal: 0,
      grandTotal,
      couponId: couponId ?? null,
      shippingAddressId,
      billingAddressId: billingAddressId ?? null,
      placedAt: now,
      securityDeposit,
      deliveryCost: 0,
      depositRefund: 0,
      settledAt: null,
      settledBy: null,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    };

    this.orders.unshift(order);

    const timeline: OrderTimeline = {
      id: `tml_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      status: "HOLD_APPLIED",
      financialStatus: "Held",
      title: "Order Placed & Security Deposit Held",
      description: `Order ${orderNumber} placed. Held BDT ${securityDeposit} as security deposit.`,
      createdBy: userId,
      createdAt: now,
    };

    this.timelines.unshift(timeline);

    NotificationService.sendNotification({
      userId,
      type: "ORDER_APPROVED",
      title: "Order Placed",
      body: `Your order #${orderNumber} has been placed successfully. Security deposit BDT ${securityDeposit} held.`,
      data: { orderId, orderNumber },
    });

    return { order, timeline };
  }

  /**
   * Updates order lifecycle status enforcing strict state machine transitions.
   */
  public static updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    updatedBy: string,
    description?: string,
  ): { order: Order; timeline: OrderTimeline } {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) {
      throw new Error(`Order '${orderId}' not found`);
    }

    const currentStatus = order.status;
    const allowed = VALID_TRANSITIONS[currentStatus] || [];

    if (currentStatus !== newStatus && !allowed.includes(newStatus)) {
      throw new Error(
        `Invalid order status transition from '${currentStatus}' to '${newStatus}'. Allowed: [${allowed.join(", ")}]`,
      );
    }

    order.status = newStatus;
    order.updatedBy = updatedBy;
    order.updatedAt = new Date();

    const timeline: OrderTimeline = {
      id: `tml_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      status: newStatus,
      financialStatus: order.financialStatus,
      title: `Status updated to ${newStatus}`,
      description: description ?? `Order status updated to ${newStatus}`,
      createdBy: updatedBy,
      createdAt: new Date(),
    };

    this.timelines.unshift(timeline);

    AuditLogService.logAction({
      actorId: updatedBy,
      action: `ORDER_STATUS_${newStatus}`,
      targetType: "Order",
      targetId: order.id,
      remarks: description ?? `Updated order #${order.orderNumber} status from ${currentStatus} to ${newStatus}`,
    });

    if (newStatus === "SHIPPED") {
      NotificationService.sendNotification({
        userId: order.userId,
        type: "ORDER_SHIPPED",
        title: "Order Shipped",
        body: `Your order #${order.orderNumber} has been shipped.`,
        data: { orderId: order.id, orderNumber: order.orderNumber },
      });
    } else if (newStatus === "DELIVERED") {
      NotificationService.sendNotification({
        userId: order.userId,
        type: "ORDER_DELIVERED",
        title: "Order Delivered",
        body: `Your order #${order.orderNumber} has been delivered.`,
        data: { orderId: order.id, orderNumber: order.orderNumber },
      });
    }

    return { order, timeline };
  }

  /**
   * Settles order finances after delivery / return inside transactional boundary.
   */
  public static settleOrder(params: {
    orderId: string;
    deliveryCost: number;
    settledBy: string;
  }): { order: Order; settlement: SettlementRecord } {
    const { orderId, deliveryCost, settledBy } = params;

    const order = this.orders.find((o) => o.id === orderId);
    if (!order) {
      throw new Error(`Order '${orderId}' not found`);
    }

    if (order.financialStatus === "Settled") {
      throw new Error(`Order '${orderId}' is already settled`);
    }

    const securityDeposit = order.securityDeposit;
    const resellerUserId = order.userId;

    WalletService.settlement({
      userId: resellerUserId,
      orderId,
      securityDeposit,
      deliveryCost,
      createdBy: settledBy,
    });

    order.deliveryCost = deliveryCost;
    order.depositRefund = Math.max(0, securityDeposit - deliveryCost);
    order.financialStatus = "Settled";
    order.status = "CLOSED";
    order.settledAt = new Date();
    order.settledBy = settledBy;
    order.updatedAt = new Date();

    const dueIncurred = deliveryCost > securityDeposit ? deliveryCost - securityDeposit : 0;

    const settlement: SettlementRecord = {
      id: `stl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      resellerId: resellerUserId,
      securityDeposit,
      deliveryCost,
      depositRefund: order.depositRefund,
      outstandingDueIncurred: dueIncurred,
      settledAt: new Date(),
      settledBy,
    };

    this.settlements.unshift(settlement);

    AuditLogService.logAction({
      actorId: settledBy,
      action: "ORDER_SETTLED",
      targetType: "Order",
      targetId: order.id,
      remarks: `Settled order #${order.orderNumber} (Delivery Cost: BDT ${deliveryCost}, Refund: BDT ${order.depositRefund}, Due Incurred: BDT ${dueIncurred})`,
    });

    if (dueIncurred > 0) {
      NotificationService.sendNotification({
        userId: resellerUserId,
        type: "OUTSTANDING_DUE_CREATED",
        title: "Outstanding Due Incurred",
        body: `Delivery cost (BDT ${deliveryCost}) exceeded security deposit (BDT ${securityDeposit}) for order #${order.orderNumber}. BDT ${dueIncurred} added to Outstanding Due.`,
        data: { orderId, dueIncurred },
      });
    }

    return { order, settlement };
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

/**
 * Input shape for `placeOrder`, exported so Server Actions can reuse it
 * (see `src/app/actions/storefront/checkoutActions.ts`).
 */
export interface PlaceOrderInput {
  userId: string;
  resellerId?: string;
  items: Array<{
    productId: string;
    productName: string;
    unitPrice: number;
    unitCost: number;
    quantity: number;
  }>;
  shippingAddressId: string;
  billingAddressId?: string;
  couponId?: string;
}

/**
 * camelCase alias for `OrderService` so callers can write `orderService.foo()`
 * against the static methods (matches the import style in the storefront/admin
 * Server Actions). Functionally identical to using the class directly.
 */
export const orderService = OrderService;
