"use server";

import { orderService, type PlaceOrderInput } from "@/lib/services";
import { eventBus } from "@/lib/events/eventBus";
import type { PaymentMethod } from "@/lib/database";
import { prisma } from "@/lib/prisma";
import type { PlacedOrder } from "@/lib/checkout";

export interface StorefrontCheckoutInput {
  userId?: string | null;
  resellerId?: string | null;
  idempotencyKey?: string | null;
  items: Array<{
    productId: string;
    variantId?: string | null;
    productName: string;
    sku?: string | null;
    unitPrice: number;
    unitCost: number;
    quantity: number;
  }>;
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

import { revalidatePath } from "next/cache";

export async function submitStorefrontOrderAction(input: StorefrontCheckoutInput) {
  try {
    const effectiveUserId = input.userId || `guest_${Date.now()}`;

    // Persist the shipping address to the database and obtain a real address ID.
    // The Address table requires a valid user FK. We use the authenticated user's ID,
    // or for guest users we skip address persistence and store contact info in order notes.
    let shippingAddressId: string;

    if (!effectiveUserId.startsWith("guest_")) {
      const addressRecord = await prisma.address.create({
        data: {
          userId: effectiveUserId,
          fullName: input.shippingAddress.fullName,
          phone: input.shippingAddress.phone,
          line1: input.shippingAddress.line1,
          line2: input.shippingAddress.line2 ?? null,
          city: input.shippingAddress.city,
          district: input.shippingAddress.district,
          postcode: input.shippingAddress.postcode,
          type: "SHIPPING",
        },
      });
      shippingAddressId = addressRecord.id;
    } else {
      // Guest user: find or create a system guest user to satisfy FK, then create address.
      const guestUser = await prisma.user.findFirst({ where: { email: "guest@bitoron.bd" } });
      const guestUserId = guestUser?.id ?? (await prisma.user.create({
        data: {
          name: "Guest",
          email: "guest@bitoron.bd",
          phone: "+8800000000000",
          status: "ACTIVE",
        },
      })).id;
      const addressRecord = await prisma.address.create({
        data: {
          userId: guestUserId,
          fullName: input.shippingAddress.fullName,
          phone: input.shippingAddress.phone,
          line1: input.shippingAddress.line1,
          line2: input.shippingAddress.line2 ?? null,
          city: input.shippingAddress.city,
          district: input.shippingAddress.district,
          postcode: input.shippingAddress.postcode,
          type: "SHIPPING",
        },
      });
      shippingAddressId = addressRecord.id;
    }

    const orderInput: PlaceOrderInput = {
      userId: effectiveUserId,
      resellerId: input.resellerId ?? undefined,
      items: input.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        sku: i.sku ?? null,
        unitPrice: i.unitPrice,
        unitCost: i.unitCost,
        quantity: i.quantity,
      })),
      shippingAddressId: shippingAddressId,
      couponId: input.couponCode ?? undefined,
    };

    const result = await orderService.placeOrder(orderInput);

    await eventBus.publish(
      "ORDER_PLACED",
      {
        orderId: result.order.id,
        orderNumber: result.order.orderNumber,
        grandTotal: Number(result.order.grandTotal),
        paymentMethod: input.paymentMethod,
      },
      effectiveUserId
    );

    revalidatePath("/", "layout");
    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    revalidatePath("/reseller");
    return {
      success: true as const,
      order: result.order,
      orderNumber: result.order.orderNumber,
    };
  } catch (error: unknown) {
    const errMessage = error instanceof Error ? error.message : "Failed to place order. Please try again.";
    console.error("[submitStorefrontOrderAction] Error:", errMessage);
    return {
      success: false as const,
      error: errMessage,
    };
  }
}

export async function getLatestCustomerOrderAction(): Promise<PlacedOrder | null> {
  try {
    const dbOrder = await prisma.order.findFirst({
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        shippingAddress: true,
        user: true,
      },
    });
    if (!dbOrder) return null;

    const placedOrder: PlacedOrder = {
      orderNumber: dbOrder.orderNumber,
      placedAt: dbOrder.createdAt.toISOString(),
      items: dbOrder.items.map((i) => ({
        product: {
          id: i.productId,
          slug: i.productName.toLowerCase().replace(/\s+/g, "-"),
          name: i.productName,
          brand: "Bitoron",
          price: Number(i.unitPrice),
          originalPrice: Number(i.unitPrice),
          profit: Number(i.unitPrice) - Number(i.unitCost),
          image: "/products/default.svg",
          tone: "amber",
          inStock: true,
        },
        quantity: i.quantity,
      })),
      contact: {
        fullName: dbOrder.shippingAddress?.fullName || dbOrder.user?.name || "Customer",
        phone: dbOrder.shippingAddress?.phone || dbOrder.user?.phone || "",
        email: dbOrder.user?.email || "",
      },
      address: {
        line1: dbOrder.shippingAddress?.line1 || dbOrder.shippingAddressId || "",
        line2: dbOrder.shippingAddress?.line2 || "",
        city: dbOrder.shippingAddress?.city || "Dhaka",
        district: dbOrder.shippingAddress?.district || "Dhaka",
        postcode: dbOrder.shippingAddress?.postcode || "1000",
      },
      deliveryMethod: {
        id: "standard",
        label: "Standard Delivery",
        description: "2-3 business days inside Dhaka",
        fee: Number(dbOrder.shippingTotal || 0),
        etaDays: "2-3 days",
      },
      paymentMethod: {
        id: "cod",
        label: "Cash on Delivery",
        description: "Pay when you receive",
        enabled: true,
      },
      coupon: null,
      totals: {
        subtotal: Number(dbOrder.subtotal || 0),
        deliveryFee: Number(dbOrder.shippingTotal || 0),
        discount: Number(dbOrder.discountTotal || 0),
        total: Number(dbOrder.grandTotal || 0),
        totalProfit: dbOrder.items.reduce(
          (sum, i) => sum + (Number(i.unitPrice) - Number(i.unitCost)) * i.quantity,
          0
        ),
      },
    };

    return placedOrder;
  } catch (error) {
    console.error("getLatestCustomerOrderAction error:", error);
    return null;
  }
}
