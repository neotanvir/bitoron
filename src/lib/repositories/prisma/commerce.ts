import { prisma } from "@/lib/db/prisma";
import type {
  Address,
  Cart,
  CartItem,
  Coupon,
  CouponType,
  ID,
  Payment,
  PaymentMethod,
  PaymentStatus,
} from "@/lib/database";
import type {
  AddressRepository,
  CartRepository,
  CouponRepository,
  PaymentRepository,
} from "../commerce";
import type { CreateInput, PaginatedResult, UpdateInput } from "../base";
import type {
  Address as PrismaAddress,
  Cart as PrismaCart,
  CartItem as PrismaCartItem,
  Coupon as PrismaCoupon,
  Payment as PrismaPayment,
} from "@prisma/client";

// Helper Transformers
function mapPrismaAddress(a: PrismaAddress): Address {
  return {
    id: a.id,
    userId: a.userId,
    type: a.type as "SHIPPING" | "BILLING",
    fullName: a.fullName,
    phone: a.phone,
    line1: a.line1,
    line2: a.line2,
    city: a.city,
    district: a.district,
    postcode: a.postcode,
    country: a.country,
    isDefault: a.isDefault,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

function mapPrismaCart(c: PrismaCart): Cart {
  return {
    id: c.id,
    userId: c.userId,
    sessionId: c.sessionId,
    status: c.status as "ACTIVE" | "CONVERTED" | "ABANDONED",
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function mapPrismaCartItem(ci: PrismaCartItem): CartItem {
  return {
    id: ci.id,
    cartId: ci.cartId,
    productId: ci.productId,
    variantId: ci.variantId,
    quantity: ci.quantity,
    createdAt: ci.createdAt,
    updatedAt: ci.updatedAt,
  };
}

function mapPrismaPayment(p: PrismaPayment): Payment {
  return {
    id: p.id,
    orderId: p.orderId,
    method: p.method as PaymentMethod,
    status: p.status as PaymentStatus,
    amount: Number(p.amount),
    currency: p.currency,
    transactionId: p.transactionId,
    gatewayResponse: (p.gatewayResponse as Record<string, unknown>) || null,
    paidAt: p.paidAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function mapPrismaCoupon(c: PrismaCoupon): Coupon {
  return {
    id: c.id,
    code: c.code,
    type: c.type as CouponType,
    value: Number(c.value),
    minSubtotal: c.minSubtotal ? Number(c.minSubtotal) : null,
    maxDiscount: c.maxDiscount ? Number(c.maxDiscount) : null,
    usageLimit: c.usageLimit,
    usageCount: c.usageCount,
    perUserLimit: c.perUserLimit,
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    isActive: c.isActive,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Prisma Address Repository
// ---------------------------------------------------------------------------
export class PrismaAddressRepository implements AddressRepository {
  async findById(id: ID): Promise<Address | null> {
    const item = await prisma.address.findUnique({ where: { id } });
    return item ? mapPrismaAddress(item) : null;
  }

  async listByUser(userId: ID): Promise<Address[]> {
    const items = await prisma.address.findMany({
      where: { userId },
      orderBy: { isDefault: "desc" },
    });
    return items.map(mapPrismaAddress);
  }

  async findDefault(userId: ID): Promise<Address | null> {
    const item = await prisma.address.findFirst({
      where: { userId, isDefault: true },
    });
    return item ? mapPrismaAddress(item) : null;
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Address>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 50;

    const [items, total] = await Promise.all([
      prisma.address.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.address.count(),
    ]);

    return { items: items.map(mapPrismaAddress), total, page, pageSize };
  }

  async create(input: CreateInput<Address>): Promise<Address> {
    const item = await prisma.address.create({
      data: {
        userId: input.userId,
        type: input.type,
        fullName: input.fullName,
        phone: input.phone,
        line1: input.line1,
        line2: input.line2,
        city: input.city,
        district: input.district,
        postcode: input.postcode,
        country: input.country || "BD",
        isDefault: input.isDefault || false,
      },
    });
    return mapPrismaAddress(item);
  }

  async update(id: ID, input: UpdateInput<Address>): Promise<Address> {
    const item = await prisma.address.update({ where: { id }, data: input });
    return mapPrismaAddress(item);
  }

  async delete(id: ID): Promise<void> {
    await prisma.address.delete({ where: { id } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Cart Repository
// ---------------------------------------------------------------------------
export class PrismaCartRepository implements CartRepository {
  async findById(id: ID): Promise<Cart | null> {
    const item = await prisma.cart.findUnique({ where: { id } });
    return item ? mapPrismaCart(item) : null;
  }

  async findActiveByUser(userId: ID): Promise<Cart | null> {
    const item = await prisma.cart.findFirst({
      where: { userId, status: "ACTIVE" },
      orderBy: { updatedAt: "desc" },
    });
    return item ? mapPrismaCart(item) : null;
  }

  async findBySession(sessionId: string): Promise<Cart | null> {
    const item = await prisma.cart.findFirst({
      where: { sessionId, status: "ACTIVE" },
      orderBy: { updatedAt: "desc" },
    });
    return item ? mapPrismaCart(item) : null;
  }

  async listItems(cartId: ID): Promise<CartItem[]> {
    const items = await prisma.cartItem.findMany({ where: { cartId } });
    return items.map(mapPrismaCartItem);
  }

  async addItem(cartId: ID, input: CreateInput<CartItem>): Promise<CartItem> {
    const existing = await prisma.cartItem.findFirst({
      where: { cartId, productId: input.productId, variantId: input.variantId ?? null },
    });

    if (existing) {
      const updated = await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: existing.quantity + input.quantity },
      });
      return mapPrismaCartItem(updated);
    }

    const created = await prisma.cartItem.create({
      data: {
        cartId,
        productId: input.productId,
        variantId: input.variantId,
        quantity: input.quantity,
      },
    });
    return mapPrismaCartItem(created);
  }

  async updateItemQuantity(itemId: ID, quantity: number): Promise<CartItem> {
    if (quantity <= 0) {
      await prisma.cartItem.delete({ where: { id: itemId } });
      throw new Error("Item removed from cart.");
    }
    const updated = await prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity },
    });
    return mapPrismaCartItem(updated);
  }

  async removeItem(itemId: ID): Promise<void> {
    await prisma.cartItem.delete({ where: { id: itemId } });
  }

  async clear(cartId: ID): Promise<void> {
    await prisma.cartItem.deleteMany({ where: { cartId } });
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Cart>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.cart.findMany({ skip: (page - 1) * pageSize, take: pageSize }),
      prisma.cart.count(),
    ]);

    return { items: items.map(mapPrismaCart), total, page, pageSize };
  }

  async create(input: CreateInput<Cart>): Promise<Cart> {
    const created = await prisma.cart.create({
      data: {
        userId: input.userId,
        sessionId: input.sessionId,
        status: input.status ?? "ACTIVE",
      },
    });
    return mapPrismaCart(created);
  }

  async update(id: ID, input: UpdateInput<Cart>): Promise<Cart> {
    const updated = await prisma.cart.update({ where: { id }, data: input });
    return mapPrismaCart(updated);
  }

  async delete(id: ID): Promise<void> {
    await prisma.cart.delete({ where: { id } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Payment Repository
// ---------------------------------------------------------------------------
export class PrismaPaymentRepository implements PaymentRepository {
  async findById(id: ID): Promise<Payment | null> {
    const item = await prisma.payment.findUnique({ where: { id } });
    return item ? mapPrismaPayment(item) : null;
  }

  async listByOrder(orderId: ID): Promise<Payment[]> {
    const items = await prisma.payment.findMany({ where: { orderId } });
    return items.map(mapPrismaPayment);
  }

  async findByTransactionId(transactionId: string): Promise<Payment | null> {
    const item = await prisma.payment.findFirst({ where: { transactionId } });
    return item ? mapPrismaPayment(item) : null;
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Payment>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.payment.findMany({ skip: (page - 1) * pageSize, take: pageSize }),
      prisma.payment.count(),
    ]);

    return { items: items.map(mapPrismaPayment), total, page, pageSize };
  }

  async create(input: CreateInput<Payment>): Promise<Payment> {
    const created = await prisma.payment.create({
      data: {
        orderId: input.orderId,
        method: input.method,
        status: input.status,
        amount: input.amount,
        currency: input.currency ?? "BDT",
        transactionId: input.transactionId,
        gatewayResponse: input.gatewayResponse ? JSON.parse(JSON.stringify(input.gatewayResponse)) : undefined,
        paidAt: input.paidAt,
      },
    });
    return mapPrismaPayment(created);
  }

  async update(id: ID, input: UpdateInput<Payment>): Promise<Payment> {
    const updated = await prisma.payment.update({
      where: { id },
      data: {
        ...input,
        gatewayResponse: input.gatewayResponse ? JSON.parse(JSON.stringify(input.gatewayResponse)) : undefined,
      },
    });
    return mapPrismaPayment(updated);
  }

  async delete(id: ID): Promise<void> {
    await prisma.payment.delete({ where: { id } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Coupon Repository
// ---------------------------------------------------------------------------
export class PrismaCouponRepository implements CouponRepository {
  async findById(id: ID): Promise<Coupon | null> {
    const item = await prisma.coupon.findUnique({ where: { id } });
    return item ? mapPrismaCoupon(item) : null;
  }

  async findByCode(code: string): Promise<Coupon | null> {
    const item = await prisma.coupon.findUnique({
      where: { code: code.toUpperCase().trim() },
    });
    return item ? mapPrismaCoupon(item) : null;
  }

  async incrementUsage(couponId: ID): Promise<void> {
    await prisma.coupon.update({
      where: { id: couponId },
      data: { usageCount: { increment: 1 } },
    });
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Coupon>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.coupon.findMany({ skip: (page - 1) * pageSize, take: pageSize }),
      prisma.coupon.count(),
    ]);

    return { items: items.map(mapPrismaCoupon), total, page, pageSize };
  }

  async create(input: CreateInput<Coupon>): Promise<Coupon> {
    const created = await prisma.coupon.create({
      data: {
        code: input.code.toUpperCase().trim(),
        type: input.type,
        value: input.value,
        minSubtotal: input.minSubtotal,
        maxDiscount: input.maxDiscount,
        usageLimit: input.usageLimit,
        usageCount: input.usageCount ?? 0,
        perUserLimit: input.perUserLimit,
        startsAt: input.startsAt,
        expiresAt: input.expiresAt,
        isActive: input.isActive ?? true,
      },
    });
    return mapPrismaCoupon(created);
  }

  async update(id: ID, input: UpdateInput<Coupon>): Promise<Coupon> {
    const updated = await prisma.coupon.update({
      where: { id },
      data: {
        ...input,
        code: input.code ? input.code.toUpperCase().trim() : undefined,
      },
    });
    return mapPrismaCoupon(updated);
  }

  async delete(id: ID): Promise<void> {
    // Soft delete coupon by marking isActive = false
    await prisma.coupon.update({
      where: { id },
      data: { isActive: false },
    });
  }
}
