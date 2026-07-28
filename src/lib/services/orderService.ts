import { prisma } from "@/lib/db/prisma";
import { calculateDeliveryCharge } from "@/lib/delivery";
import { eventBus } from "@/lib/events/eventBus";
import type { ID, Order, OrderStatus, PaymentMethod } from "@/lib/database";
import type { OrderQuery } from "@/lib/repositories";
import { PrismaOrderRepository } from "@/lib/repositories/prisma";
import { Prisma } from "@prisma/client";

export interface PlaceOrderLineItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
}

export interface PlaceOrderInput {
  userId: string;
  resellerId?: string | null;
  idempotencyKey?: string | null;
  items: PlaceOrderLineItemInput[];
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string | null;
    city: string;
    district: string;
    postcode: string;
  };
  couponCode?: string | null;
  paymentMethod: PaymentMethod;
}

export class OrderService {
  private orderRepo = new PrismaOrderRepository();

  async getOrderById(id: ID): Promise<Order | null> {
    return this.orderRepo.findById(id);
  }

  async getOrderByNumber(orderNumber: string): Promise<Order | null> {
    return this.orderRepo.findByOrderNumber(orderNumber);
  }

  async queryOrders(params: OrderQuery) {
    return this.orderRepo.query(params);
  }

  async updateOrderStatus(orderId: ID, newStatus: OrderStatus): Promise<Order> {
    return this.orderRepo.updateStatus(orderId, newStatus);
  }

  /**
   * Atomic Checkout Transaction Engine:
   * Idempotency-safeguarded, validates pricing, reserves stock, creates Order + OrderItems + Payment + Commission,
   * all inside a single database transaction (`prisma.$transaction()`).
   */
  async placeOrder(input: PlaceOrderInput): Promise<{ order: Order; orderNumber: string }> {
    if (!input.items || input.items.length === 0) {
      throw new Error("Cannot place an order with an empty cart.");
    }

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check: Prevent duplicate order creation at PostgreSQL level via @unique idempotencyKey
      if (input.idempotencyKey) {
        const existing = await tx.order.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) {
          return {
            order: {
              id: existing.id,
              orderNumber: existing.orderNumber,
              userId: existing.userId,
              resellerId: existing.resellerId,
              status: existing.status as OrderStatus,
              currency: existing.currency,
              subtotal: Number(existing.subtotal),
              discountTotal: Number(existing.discountTotal),
              shippingTotal: Number(existing.shippingTotal),
              taxTotal: Number(existing.taxTotal),
              grandTotal: Number(existing.grandTotal),
              totalProfit: Number(existing.totalProfit),
              couponId: existing.couponId,
              shippingAddressId: existing.shippingAddressId,
              billingAddressId: existing.billingAddressId,
              placedAt: existing.placedAt,
              createdAt: existing.createdAt,
              updatedAt: existing.updatedAt,
            },
            orderNumber: existing.orderNumber,
          };
        }
      }

      // 1. Fetch catalog products to verify server pricing & inventory
      const productIds = input.items.map((i) => i.productId);
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds } },
      });

      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      let subtotal = 0;
      let totalProfit = 0;

      const preparedItems = [];

      for (const item of input.items) {
        const p = productMap.get(item.productId);
        if (!p) {
          throw new Error(`Product ID ${item.productId} is no longer available.`);
        }

        if (p.status !== "ACTIVE") {
          throw new Error(`Product '${p.name}' is currently unavailable for purchase.`);
        }

        const unitPrice = Number(p.price);
        const unitCost = Number(p.cost);
        const lineTotal = unitPrice * item.quantity;
        const lineProfit = Math.max(0, unitPrice - unitCost) * item.quantity;

        subtotal += lineTotal;
        totalProfit += lineProfit;

        preparedItems.push({
          productId: p.id,
          variantId: item.variantId ?? null,
          productName: p.name,
          sku: p.slug,
          unitPrice,
          unitCost,
          quantity: item.quantity,
          lineTotal,
          resellerProfit: lineProfit,
        });

        // Reserve stock atomically
        const inventory = await tx.inventory.findUnique({ where: { variantId: item.variantId || p.id } });
        if (inventory) {
          if (inventory.quantity - inventory.reserved < item.quantity) {
            throw new Error(`Insufficient stock for product '${p.name}'.`);
          }
          await tx.inventory.update({
            where: { id: inventory.id },
            data: { reserved: { increment: item.quantity } },
          });

          await tx.inventoryLog.create({
            data: {
              inventoryId: inventory.id,
              variantId: inventory.variantId,
              quantityDelta: 0,
              reservedDelta: item.quantity,
              quantityAfter: inventory.quantity,
              reservedAfter: inventory.reserved + item.quantity,
              reason: "ORDER_CHECKOUT_RESERVATION",
            },
          });
        }
      }

      // 2. Validate Coupon & Enforce Capacity Limit Atomically
      let discountTotal = 0;
      let couponId: string | null = null;

      if (input.couponCode) {
        const coupon = await tx.coupon.findUnique({
          where: { code: input.couponCode.toUpperCase().trim() },
        });

        if (coupon && coupon.isActive) {
          if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
            throw new Error(`Coupon '${coupon.code}' has reached its maximum redemption limit.`);
          }

          const minSub = coupon.minSubtotal ? Number(coupon.minSubtotal) : 0;
          if (subtotal >= minSub) {
            couponId = coupon.id;
            if (coupon.type === "FIXED") {
              discountTotal = Number(coupon.value);
            } else if (coupon.type === "PERCENTAGE") {
              const calc = (subtotal * Number(coupon.value)) / 100;
              const maxDisc = coupon.maxDiscount ? Number(coupon.maxDiscount) : Infinity;
              discountTotal = Math.min(calc, maxDisc);
            }
            // Increment coupon usage count atomically
            await tx.coupon.update({
              where: { id: coupon.id },
              data: { usageCount: { increment: 1 } },
            });
          }
        }
      }

      // 3. Resolve Delivery Charge by District & Upazila
      const deliveryCalc = calculateDeliveryCharge(input.shippingAddress.district, input.shippingAddress.city);
      const shippingTotal = deliveryCalc.charge;

      const grandTotal = Math.max(0, subtotal + shippingTotal - discountTotal);

      // 4. Create Shipping Address
      const shippingAddress = await tx.address.create({
        data: {
          userId: input.userId,
          type: "SHIPPING",
          fullName: input.shippingAddress.fullName,
          phone: input.shippingAddress.phone,
          line1: input.shippingAddress.line1,
          line2: input.shippingAddress.line2,
          city: input.shippingAddress.city,
          district: input.shippingAddress.district,
          postcode: input.shippingAddress.postcode,
          country: "BD",
          isDefault: false,
        },
      });

      // 5. Generate Transaction-Safe Atomic Business Order Number (e.g. BIT-2026-000001)
      const year = new Date().getFullYear();
      const seq = await tx.orderSequence.upsert({
        where: { year },
        update: { current: { increment: 1 } },
        create: { year, current: 1 },
      });
      const seqStr = seq.current.toString().padStart(6, "0");
      const orderNumber = `BIT-${year}-${seqStr}`;

      // 6. Create Order with Database-Enforced Idempotency
      let createdOrder;
      try {
        createdOrder = await tx.order.create({
          data: {
            orderNumber,
            idempotencyKey: input.idempotencyKey ?? null,
            userId: input.userId,
            resellerId: input.resellerId ?? null,
            status: "PENDING",
            currency: "BDT",
            subtotal,
            discountTotal,
            shippingTotal,
            taxTotal: 0,
            grandTotal,
            totalProfit,
            couponId,
            shippingAddressId: shippingAddress.id,
            placedAt: new Date(),
          },
        });
      } catch (err: unknown) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
          // If idempotencyKey duplicate constraint was hit in race condition, fetch existing order
          if (input.idempotencyKey) {
            const existing = await tx.order.findUnique({
              where: { idempotencyKey: input.idempotencyKey },
            });
            if (existing) {
              return {
                order: {
                  id: existing.id,
                  orderNumber: existing.orderNumber,
                  userId: existing.userId,
                  resellerId: existing.resellerId,
                  status: existing.status as OrderStatus,
                  currency: existing.currency,
                  subtotal: Number(existing.subtotal),
                  discountTotal: Number(existing.discountTotal),
                  shippingTotal: Number(existing.shippingTotal),
                  taxTotal: Number(existing.taxTotal),
                  grandTotal: Number(existing.grandTotal),
                  totalProfit: Number(existing.totalProfit),
                  couponId: existing.couponId,
                  shippingAddressId: existing.shippingAddressId,
                  billingAddressId: existing.billingAddressId,
                  placedAt: existing.placedAt,
                  createdAt: existing.createdAt,
                  updatedAt: existing.updatedAt,
                },
                orderNumber: existing.orderNumber,
              };
            }
          }
        }
        throw err;
      }

      // Publish ORDER_PLACED domain event
      await eventBus.publish(
        "ORDER_PLACED",
        {
          orderId: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          userId: createdOrder.userId,
          grandTotal,
        },
        input.userId
      );

      // 7. Create OrderItems
      for (const item of preparedItems) {
        await tx.orderItem.create({
          data: {
            orderId: createdOrder.id,
            productId: item.productId,
            variantId: item.variantId,
            productName: item.productName,
            sku: item.sku,
            unitPrice: item.unitPrice,
            unitCost: item.unitCost,
            quantity: item.quantity,
            lineTotal: item.lineTotal,
            resellerProfit: item.resellerProfit,
          },
        });
      }

      // 8. Create Payment Attempt Record
      await tx.payment.create({
        data: {
          orderId: createdOrder.id,
          method: input.paymentMethod,
          status: "PENDING",
          amount: grandTotal,
          currency: "BDT",
        },
      });

      // 9. Create Reseller Commission Accrual Record (PENDING)
      // Note: Wallet withdrawable balance is NOT credited here. Credit occurs only upon status = APPROVED.
      if (input.resellerId && totalProfit > 0) {
        await tx.commission.create({
          data: {
            resellerId: input.resellerId,
            orderId: createdOrder.id,
            amount: totalProfit,
            rate: 15.0,
            status: "PENDING",
          },
        });
      }

      return {
        order: {
          id: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          userId: createdOrder.userId,
          resellerId: createdOrder.resellerId,
          status: createdOrder.status as OrderStatus,
          currency: createdOrder.currency,
          subtotal: Number(createdOrder.subtotal),
          discountTotal: Number(createdOrder.discountTotal),
          shippingTotal: Number(createdOrder.shippingTotal),
          taxTotal: Number(createdOrder.taxTotal),
          grandTotal: Number(createdOrder.grandTotal),
          totalProfit: Number(createdOrder.totalProfit),
          couponId: createdOrder.couponId,
          shippingAddressId: createdOrder.shippingAddressId,
          billingAddressId: createdOrder.billingAddressId,
          placedAt: createdOrder.placedAt,
          createdAt: createdOrder.createdAt,
          updatedAt: createdOrder.updatedAt,
        },
        orderNumber,
      };
    });
  }
}

export const orderService = new OrderService();
