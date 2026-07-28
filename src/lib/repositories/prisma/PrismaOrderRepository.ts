import type { Order, OrderItem, OrderStatus } from "@/lib/database";
import type { OrderQuery, OrderRepository } from "../commerce";
import type { PaginatedResult, Pagination } from "../base";
import { prisma } from "@/lib/prisma";

export class PrismaOrderRepository implements OrderRepository {
  private mockOrders: Map<string, Order> = new Map();
  private mockItems: Map<string, OrderItem[]> = new Map();

  private isLiveDbConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL);
  }

  public async findById(id: string): Promise<Order | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.order.findUnique({ where: { id } });
      return record ? this.mapOrder(record) : null;
    }
    return this.mockOrders.get(id) ?? null;
  }

  public async findByOrderNumber(orderNumber: string): Promise<Order | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.order.findUnique({ where: { orderNumber } });
      return record ? this.mapOrder(record) : null;
    }
    return Array.from(this.mockOrders.values()).find((o) => o.orderNumber === orderNumber) ?? null;
  }

  public async query(params: OrderQuery): Promise<PaginatedResult<Order>> {
    const page = params.pagination?.page ?? 1;
    const pageSize = params.pagination?.pageSize ?? 20;

    if (this.isLiveDbConfigured()) {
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

    let filtered = Array.from(this.mockOrders.values());
    if (params.userId) filtered = filtered.filter((o) => o.userId === params.userId);
    if (params.resellerId) filtered = filtered.filter((o) => o.resellerId === params.resellerId);
    if (params.status) filtered = filtered.filter((o) => o.status === params.status);

    const items = filtered.slice((page - 1) * pageSize, page * pageSize);
    return { items, total: filtered.length, page, pageSize };
  }

  public async listItems(orderId: string): Promise<OrderItem[]> {
    if (this.isLiveDbConfigured()) {
      const records = await prisma.orderItem.findMany({ where: { orderId } });
      return records.map(this.mapOrderItem);
    }
    return this.mockItems.get(orderId) ?? [];
  }

  public async updateStatus(orderId: string, status: OrderStatus): Promise<Order> {
    return this.update(orderId, { status });
  }

  public async findMany(params?: { pagination?: Pagination }): Promise<PaginatedResult<Order>> {
    return this.query({ pagination: params?.pagination });
  }

  public async create(input: Order): Promise<Order> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.order.create({
        data: {
          id: input.id,
          orderNumber: input.orderNumber,
          userId: input.userId,
          resellerId: input.resellerId,
          status: input.status as unknown as import("@prisma/client").$Enums.OrderStatus,
          financialStatus: input.financialStatus as unknown as import("@prisma/client").$Enums.OrderFinancialStatus,
          currency: input.currency,
          subtotal: input.subtotal,
          discountTotal: input.discountTotal,
          shippingTotal: input.shippingTotal,
          taxTotal: input.taxTotal,
          grandTotal: input.grandTotal,
          couponId: input.couponId,
          shippingAddressId: input.shippingAddressId,
          billingAddressId: input.billingAddressId,
          placedAt: input.placedAt,
          securityDeposit: input.securityDeposit,
          deliveryCost: input.deliveryCost,
          depositRefund: input.depositRefund,
        },
      });
      return this.mapOrder(record);
    }
    this.mockOrders.set(input.id, input);
    return input;
  }

  public async update(id: string, input: Partial<Order>): Promise<Order> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.order.update({
        where: { id },
        data: {
          status: input.status ? (input.status as unknown as import("@prisma/client").$Enums.OrderStatus) : undefined,
          financialStatus: input.financialStatus ? (input.financialStatus as unknown as import("@prisma/client").$Enums.OrderFinancialStatus) : undefined,
          deliveryCost: input.deliveryCost,
          depositRefund: input.depositRefund,
          settledAt: input.settledAt,
          settledBy: input.settledBy,
        },
      });
      return this.mapOrder(record);
    }
    const existing = this.mockOrders.get(id);
    if (!existing) throw new Error(`Order '${id}' not found`);
    const updated = { ...existing, ...input, updatedAt: new Date() };
    this.mockOrders.set(id, updated);
    return updated;
  }

  public async delete(id: string): Promise<void> {
    if (this.isLiveDbConfigured()) {
      await prisma.order.delete({ where: { id } });
      return;
    }
    this.mockOrders.delete(id);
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
      securityDeposit: Number(r.securityDeposit || 0),
      deliveryCost: Number(r.deliveryCost || 0),
      depositRefund: Number(r.depositRefund || 0),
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
