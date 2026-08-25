import type { Order, OrderItem, OrderStatus, PaymentMethod } from "@/lib/database";
import type { OrderQuery, OrderRepository } from "../commerce";
import type { PaginatedResult, Pagination } from "../base";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateOrderNumber } from "@/lib/orders/orderNumber";
import { COUPON_PER_USER_LIMIT_MESSAGE } from "@/lib/checkout/couponRules";

export interface CreateOrderItemInput {
  productId: string;
  variantId?: string | null;
  productName: string;
  sku?: string | null;
  unitPrice: number;
  unitCost: number;
  unitProfit?: number;
  lineProfit?: number;
  quantity: number;
}

export interface CreateOrderInput {
  /**
   * Almost always omit this — when absent, `createOrder` generates the real
   * `YYMMDD-NNNNN` order number itself (see `generateOrderNumber`) atomically
   * inside the same transaction the order row is created in. Only pass an
   * explicit value for a verbatim insert of an already-fully-formed `Order`
   * (see `create()` below).
   */
  orderNumber?: string;
  idempotencyKey?: string | null;
  userId: string;
  resellerId?: string | null;
  shippingAddressId: string;
  billingAddressId?: string | null;
  /** Optional per-order contact email — see schema comment on `Order.contactEmail`. */
  contactEmail?: string | null;
  paymentMethod?: PaymentMethod | string | null;
  items: CreateOrderItemInput[];
  subtotal: number;
  discountTotal?: number;
  shippingTotal?: number;
  taxTotal?: number;
  grandTotal: number;
  securityDeposit?: number;
  deliveryCost?: number;
  resellerProfit?: number;
  platformCost?: number;
  couponId?: string | null;
}

export class PrismaOrderRepository implements OrderRepository {
  public async findById(id: string): Promise<Order | null> {
    const record = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        timeline: { orderBy: { createdAt: "asc" } },
        shippingAddress: true,
      },
    });
    return record ? this.mapOrder(record) : null;
  }

  public async findByOrderNumber(orderNumber: string): Promise<Order | null> {
    const record = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: true,
        timeline: { orderBy: { createdAt: "asc" } },
        shippingAddress: true,
      },
    });
    return record ? this.mapOrder(record) : null;
  }

  public async query(params: OrderQuery): Promise<PaginatedResult<Order>> {
    const page = params.pagination?.page ?? 1;
    const pageSize = params.pagination?.pageSize ?? 20;

    const where: Record<string, unknown> = {};
    if (params.userId) where.userId = params.userId;
    if (params.resellerId) where.resellerId = params.resellerId;
    if (params.status) where.status = params.status;

    const [records, total] = await Promise.all([
      prisma.order.findMany({ where, skip: (page - 1) * pageSize, take: pageSize, orderBy: { createdAt: "desc" } }),
      prisma.order.count({ where }),
    ]);
    return { items: records.map(this.mapOrder), total, page, pageSize };
  }

  public async listItems(orderId: string): Promise<OrderItem[]> {
    const records = await prisma.orderItem.findMany({ where: { orderId } });
    return records.map(this.mapOrderItem);
  }

  /**
   * Creates an order (order number, coupon usage, inventory deduction, order
   * + items + timeline) atomically. When `tx` is provided the whole pipeline
   * joins the caller's transaction (BTR-024 unified checkout); otherwise it
   * runs in a standalone transaction of its own, exactly as before.
   */
  public async createOrder(input: CreateOrderInput, tx?: Prisma.TransactionClient): Promise<Order> {
    const {
      orderNumber: providedOrderNumber,
      idempotencyKey,
      userId,
      resellerId,
      shippingAddressId,
      billingAddressId,
      contactEmail,
      paymentMethod,
      items,
      subtotal,
      discountTotal = 0,
      shippingTotal = 0,
      taxTotal = 0,
      grandTotal,
      securityDeposit = 0,
      deliveryCost = 0,
      resellerProfit = 0,
      platformCost = 0,
      couponId,
    } = input;

    const run = async (db: Prisma.TransactionClient) => {
      // Generated inside this transaction (not before it) so the sequence
      // increment is atomic with — and rolls back together with — the order
      // it belongs to. See generateOrderNumber() for the concurrency-safety
      // reasoning.
      const orderNumber = providedOrderNumber ?? (await generateOrderNumber(db));

      if (couponId) {
        const updatedCoupon = await db.coupon.update({
          where: { id: couponId },
          data: { usageCount: { increment: 1 } },
        });

        if (!updatedCoupon.isActive) {
          throw new Error("This coupon is no longer active.");
        }

        if (updatedCoupon.usageLimit != null && updatedCoupon.usageCount > updatedCoupon.usageLimit) {
          throw new Error("This coupon has reached its maximum usage limit.");
        }

        if (userId && updatedCoupon.perUserLimit != null) {
          const priorRedemptions = await db.order.count({
            where: { couponId, userId },
          });
          if (priorRedemptions + 1 > updatedCoupon.perUserLimit) {
            throw new Error(COUPON_PER_USER_LIMIT_MESSAGE);
          }
        }
      }

      // BTR-024: resolve each item's primary variant when the caller didn't
      // supply one — previously `!item.variantId` silently skipped the stock
      // guard entirely (the storefront cart doesn't track variants). The
      // resolved id is also persisted on the OrderItem so later inventory
      // restoration in orderService.updateOrderStatus can find it. Products
      // without any variant have no Inventory row to guard and are skipped.
      const productsWithoutVariant = [...new Set(items.filter((i) => !i.variantId).map((i) => i.productId))];
      const primaryVariantByProduct = new Map<string, string>();
      if (productsWithoutVariant.length > 0) {
        const primaryVariants = await db.productVariant.findMany({
          where: { productId: { in: productsWithoutVariant } },
          orderBy: [{ productId: "asc" }, { position: "asc" }],
          select: { id: true, productId: true },
        });
        for (const variant of primaryVariants) {
          if (!primaryVariantByProduct.has(variant.productId)) {
            primaryVariantByProduct.set(variant.productId, variant.id);
          }
        }
      }
      const resolvedItems = items.map((item) => ({
        ...item,
        variantId: item.variantId ?? primaryVariantByProduct.get(item.productId) ?? null,
      }));

      // Atomic stock deduction with oversell protection — same rule the
      // reseller panel already enforces (src/app/actions/reseller/orderActions.ts).
      // The conditional updateMany is the guard: it only matches (and
      // decrements) when quantity >= requested, so a racing buyer can never
      // oversell. Items with no resolvable variant (no Inventory row to
      // guard) are left alone, matching that existing behavior.
      for (const item of resolvedItems) {
        if (!item.variantId) continue;

        const updatedInv = await db.inventory.updateMany({
          where: {
            variantId: item.variantId,
            quantity: { gte: item.quantity },
          },
          data: {
            quantity: { decrement: item.quantity },
          },
        });

        if (updatedInv.count === 0) {
          throw new Error(
            `Insufficient stock available for ${item.productName}. Requested: ${item.quantity}.`,
          );
        }
      }

      return db.order.create({
        data: {
          orderNumber,
          idempotencyKey,
          userId,
          resellerId: resellerId ?? null,
          shippingAddressId,
          billingAddressId: billingAddressId ?? null,
          contactEmail: contactEmail ?? null,
          subtotal,
          discountTotal,
          shippingTotal,
          taxTotal,
          grandTotal,
          securityDeposit,
          deliveryCost,
          resellerProfit,
          platformCost,
          couponId: couponId ?? null,
          status: "PENDING",
          financialStatus: "HELD",
          payments: {
            create: {
              method: (paymentMethod as PaymentMethod) ?? "COD",
              amount: grandTotal,
              currency: "BDT",
              status: "PENDING",
            },
          },
          items: {
            create: resolvedItems.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? null,
              productName: item.productName,
              sku: item.sku ?? null,
              unitPrice: item.unitPrice,
              unitCost: item.unitCost,
              unitProfit: item.unitProfit ?? Math.max(0, item.unitPrice - item.unitCost),
              lineProfit: item.lineProfit ?? Math.max(0, item.unitPrice - item.unitCost) * item.quantity,
              quantity: item.quantity,
              lineTotal: item.unitPrice * item.quantity,
            })),
          },
          timeline: {
            create: {
              status: "PENDING",
              financialStatus: "HELD",
              title: "Order Placed",
              description: `Order ${orderNumber} placed successfully`,
              createdBy: userId,
            },
          },
        },
        include: {
          items: true,
          timeline: true,
          payments: true,
        },
      });
    };

    const record = tx ? await run(tx) : await prisma.$transaction(run);

    return this.mapOrder(record);
  }

  public async updateStatus(
    id: string,
    newStatus: OrderStatus,
    actorId?: string,
    title?: string,
    description?: string,
  ): Promise<Order> {
    const record = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id },
        data: {
          status: newStatus as unknown as import("@prisma/client").$Enums.OrderStatus,
          updatedBy: actorId,
        },
        include: { items: true },
      });

      await tx.orderTimeline.create({
        data: {
          orderId: id,
          status: newStatus as unknown as import("@prisma/client").$Enums.OrderStatus,
          financialStatus: updated.financialStatus,
          title: title ?? `Status updated to ${newStatus}`,
          description: description ?? `Order status updated to ${newStatus}`,
          createdBy: actorId ?? null,
        },
      });

      return updated;
    });

    return this.mapOrder(record);
  }

  public async findMany(params?: { pagination?: Pagination }): Promise<PaginatedResult<Order>> {
    return this.query({ pagination: params?.pagination });
  }

  public async create(input: Order): Promise<Order> {
    return this.createOrder({
      orderNumber: input.orderNumber,
      userId: input.userId,
      resellerId: input.resellerId,
      shippingAddressId: input.shippingAddressId,
      billingAddressId: input.billingAddressId,
      subtotal: input.subtotal,
      discountTotal: input.discountTotal,
      shippingTotal: input.shippingTotal,
      taxTotal: input.taxTotal,
      grandTotal: input.grandTotal,
      securityDeposit: input.securityDeposit,
      deliveryCost: input.deliveryCost,
      resellerProfit: input.resellerProfit,
      platformCost: input.platformCost,
      couponId: input.couponId,
      items: [],
    });
  }

  public async update(id: string, input: Partial<Order>): Promise<Order> {
    const record = await prisma.order.update({
      where: { id },
      data: {
        status: input.status ? (input.status as unknown as import("@prisma/client").$Enums.OrderStatus) : undefined,
        financialStatus: input.financialStatus ? (input.financialStatus as unknown as import("@prisma/client").$Enums.OrderFinancialStatus) : undefined,
        deliveryCost: input.deliveryCost,
        depositRefund: input.depositRefund,
        settledAt: input.settledAt,
        settledBy: input.settledBy,
        handedToCourierAt: input.handedToCourierAt,
        courierReturnFee: input.courierReturnFee,
      },
    });
    return this.mapOrder(record);
  }

  public async delete(id: string): Promise<void> {
    await prisma.order.delete({ where: { id } });
  }

  private mapOrder(record: unknown): Order {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      orderNumber: String(r.orderNumber),
      userId: String(r.userId),
      resellerId: r.resellerId ? String(r.resellerId) : null,
      status: r.status as Order["status"],
      financialStatus: r.financialStatus as Order["financialStatus"],
      currency: String(r.currency || "BDT"),
      subtotal: Number(r.subtotal),
      discountTotal: Number(r.discountTotal),
      shippingTotal: Number(r.shippingTotal),
      taxTotal: Number(r.taxTotal),
      grandTotal: Number(r.grandTotal),
      couponId: r.couponId ? String(r.couponId) : null,
      shippingAddressId: String(r.shippingAddressId),
      billingAddressId: r.billingAddressId ? String(r.billingAddressId) : null,
      placedAt: new Date(r.placedAt as string | number | Date),
      contactEmail: r.contactEmail ? String(r.contactEmail) : null,
      securityDeposit: Number(r.securityDeposit || 0),
      deliveryCost: Number(r.deliveryCost || 0),
      depositRefund: Number(r.depositRefund || 0),
      resellerProfit: Number(r.resellerProfit || 0),
      platformCost: Number(r.platformCost || 0),
      handedToCourierAt: r.handedToCourierAt ? new Date(r.handedToCourierAt as string | number | Date) : null,
      courierReturnFee: Number(r.courierReturnFee || 0),
      settledAt: r.settledAt ? new Date(r.settledAt as string | number | Date) : null,
      settledBy: r.settledBy ? String(r.settledBy) : null,
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }

  private mapOrderItem(record: unknown): OrderItem {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      orderId: String(r.orderId),
      productId: String(r.productId),
      variantId: r.variantId ? String(r.variantId) : null,
      productName: String(r.productName),
      sku: r.sku ? String(r.sku) : null,
      unitPrice: Number(r.unitPrice),
      unitCost: Number(r.unitCost),
      quantity: Number(r.quantity),
      lineTotal: Number(r.lineTotal),
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }
}
