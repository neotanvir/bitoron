import "server-only";
import { prisma } from "@/lib/prisma";
import type { OrderStatus as PrismaOrderStatus, OrderFinancialStatus as PrismaOrderFinancialStatus } from "@prisma/client";

export interface CreateOrderItemInput {
  productId: string;
  variantId?: string | null;
  productName: string;
  sku?: string | null;
  unitPrice: number;
  unitCost: number;
  quantity: number;
}

export interface CreateOrderInput {
  orderNumber: string;
  idempotencyKey?: string | null;
  userId: string;
  resellerId?: string | null;
  shippingAddressId: string;
  billingAddressId?: string | null;
  items: CreateOrderItemInput[];
  subtotal: number;
  discountTotal?: number;
  shippingTotal?: number;
  taxTotal?: number;
  grandTotal: number;
  securityDeposit?: number;
  deliveryCost?: number;
  couponId?: string | null;
}

export interface RecordTimelineEventInput {
  orderId: string;
  status: string;
  financialStatus: string;
  title: string;
  description?: string | null;
  createdBy?: string | null;
}

export class PrismaOrderRepository {
  public async createOrder(input: CreateOrderInput) {
    const {
      orderNumber,
      idempotencyKey,
      userId,
      resellerId,
      shippingAddressId,
      billingAddressId,
      items,
      subtotal,
      discountTotal = 0,
      shippingTotal = 0,
      taxTotal = 0,
      grandTotal,
      securityDeposit = 0,
      deliveryCost = 0,
      couponId,
    } = input;

    return prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          orderNumber,
          idempotencyKey,
          userId,
          resellerId: resellerId ?? null,
          shippingAddressId,
          billingAddressId: billingAddressId ?? null,
          subtotal,
          discountTotal,
          shippingTotal,
          taxTotal,
          grandTotal,
          securityDeposit,
          deliveryCost,
          couponId: couponId ?? null,
          status: "PENDING",
          financialStatus: "HELD",
          items: {
            create: items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId ?? null,
              productName: item.productName,
              sku: item.sku ?? null,
              unitPrice: item.unitPrice,
              unitCost: item.unitCost,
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
          shippingAddress: true,
        },
      });

      return order;
    });
  }

  public async findById(id: string) {
    return prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        timeline: { orderBy: { createdAt: "asc" } },
        shippingAddress: true,
        billingAddress: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
        reseller: { select: { id: true, storeName: true, storeSlug: true } },
      },
    });
  }

  public async findByOrderNumber(orderNumber: string) {
    return prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: true,
        timeline: { orderBy: { createdAt: "asc" } },
        shippingAddress: true,
        billingAddress: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
        reseller: { select: { id: true, storeName: true, storeSlug: true } },
      },
    });
  }

  public async listOrders(filters?: {
    userId?: string;
    resellerId?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }) {
    const where = {
      ...(filters?.userId ? { userId: filters.userId } : {}),
      ...(filters?.resellerId ? { resellerId: filters.resellerId } : {}),
      ...(filters?.status ? { status: filters.status as PrismaOrderStatus } : {}),
    };

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        take: filters?.limit ?? 50,
        skip: filters?.offset ?? 0,
        orderBy: { createdAt: "desc" },
        include: {
          items: true,
          shippingAddress: true,
          user: { select: { id: true, name: true, email: true, phone: true } },
          reseller: true,
        },
      }),
    ]);

    return { total, orders };
  }

  public async updateStatus(
    id: string,
    newStatus: string,
    actorId: string,
    title: string,
    description?: string,
  ) {
    const prismaStatus = (
      newStatus === "CLOSED" ? "CLOSED" : newStatus === "HOLD_APPLIED" ? "HOLD_APPLIED" : newStatus
    ) as PrismaOrderStatus;

    return prisma.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id },
        data: {
          status: prismaStatus,
          updatedBy: actorId,
        },
        include: { items: true },
      });

      await tx.orderTimeline.create({
        data: {
          orderId: id,
          status: prismaStatus,
          financialStatus: order.financialStatus,
          title,
          description: description ?? `Status updated to ${newStatus}`,
          createdBy: actorId,
        },
      });

      return order;
    });
  }

  public async recordTimelineEvent(input: RecordTimelineEventInput) {
    return prisma.orderTimeline.create({
      data: {
        orderId: input.orderId,
        status: input.status as PrismaOrderStatus,
        financialStatus: input.financialStatus as PrismaOrderFinancialStatus,
        title: input.title,
        description: input.description ?? null,
        createdBy: input.createdBy ?? null,
      },
    });
  }
}
