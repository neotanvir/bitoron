"use server";

import { orderService, type PlaceOrderInput } from "@/lib/services";
import { eventBus } from "@/lib/events/eventBus";
import type { PaymentMethod } from "@/lib/database";
import { prisma } from "@/lib/prisma";
import type { PlacedOrder } from "@/lib/checkout";
import { resolveDeliveryZone } from "@/lib/delivery";
import { getDeliveryCharges } from "@/lib/delivery/settings";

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
    // Resolve a real, persisted User.id for this checkout. Order.userId and
    // Address.userId are both FK-constrained to User.id, so every checkout path
    // (guest, logged-in customer, logged-in reseller) must end up with an actual
    // database user — never a temporary placeholder like `guest_<timestamp>`.
    let resolvedUserId: string;

    if (input.userId) {
      resolvedUserId = input.userId;
    } else {
      // Guest checkout: find or create a system guest user to satisfy the FK.
      const guestUser = await prisma.user.findFirst({ where: { email: "guest@bitoron.bd" } });
      resolvedUserId = guestUser?.id ?? (await prisma.user.create({
        data: {
          name: "Guest",
          email: "guest@bitoron.bd",
          phone: "+8800000000000",
          status: "ACTIVE",
        },
      })).id;
    }

    // Resolve the coupon against the real Coupon table *before* creating any
    // records. `couponCode` is a human-readable code (e.g. "WELCOME100"), not
    // the row id — Order.couponId is FK-constrained to Coupon.id, so the code
    // must never be written there directly (that FK violation is what
    // previously crashed checkout whenever a coupon was applied). Doing this
    // first also avoids leaving an orphaned Address record behind when the
    // coupon turns out to be invalid.
    let couponId: string | undefined;
    let discountTotal = 0;

    if (input.couponCode) {
      const subtotal = input.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
      const coupon = await prisma.coupon.findUnique({
        where: { code: input.couponCode.trim().toUpperCase() },
      });

      const now = new Date();
      const isValid =
        !!coupon &&
        coupon.isActive &&
        (!coupon.startsAt || coupon.startsAt <= now) &&
        (!coupon.expiresAt || coupon.expiresAt >= now) &&
        (!coupon.minSubtotal || subtotal >= Number(coupon.minSubtotal)) &&
        (coupon.usageLimit == null || coupon.usageCount < coupon.usageLimit);

      if (!isValid) {
        return {
          success: false as const,
          error: coupon ? "This coupon is no longer valid." : "This coupon code is not valid.",
        };
      }

      const rawDiscount =
        coupon.type === "PERCENTAGE" ? (subtotal * Number(coupon.value)) / 100 : Number(coupon.value);
      const cap = coupon.maxDiscount ? Math.min(Number(coupon.maxDiscount), subtotal) : subtotal;
      discountTotal = Math.min(Math.round(rawDiscount), cap);
      couponId = coupon.id;
    }

    const addressRecord = await prisma.address.create({
      data: {
        userId: resolvedUserId,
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
    const shippingAddressId: string = addressRecord.id;

    // Authoritative delivery fee: resolved from the address just persisted and
    // the current admin-configured rates, never from a client-submitted number.
    // Any fee shown during checkout is only an estimate — this is the value
    // that actually gets charged.
    const deliveryZone = resolveDeliveryZone(input.shippingAddress.district, input.shippingAddress.city);
    const deliveryCharges = await getDeliveryCharges();
    const shippingTotal = deliveryCharges[deliveryZone];

    const orderInput: PlaceOrderInput = {
      userId: resolvedUserId,
      resellerId: input.resellerId ?? undefined,
      items: input.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId ?? null,
        productName: i.productName,
        sku: i.sku ?? null,
        unitPrice: i.unitPrice,
        unitCost: i.unitCost,
        quantity: i.quantity,
      })),
      shippingAddressId: shippingAddressId,
      couponId,
      discountTotal,
      shippingTotal,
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
      resolvedUserId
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

    // OrderItem has no direct Product relation (only a denormalized productId +
    // productName snapshot), so the real slug/image have to be looked up
    // separately. "/products/default.svg" (the previous fallback) does not
    // exist anywhere under public/ and rendered a broken image on every order.
    const productIds = [...new Set(dbOrder.items.map((i) => i.productId))];
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        slug: true,
        images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
      },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    const placedOrder: PlacedOrder = {
      orderNumber: dbOrder.orderNumber,
      placedAt: dbOrder.createdAt.toISOString(),
      items: dbOrder.items.map((i) => {
        const product = productById.get(i.productId);
        const slug = product?.slug ?? i.productName.toLowerCase().replace(/\s+/g, "-");
        return {
          product: {
            id: i.productId,
            slug,
            name: i.productName,
            brand: "Bitoron",
            price: Number(i.unitPrice),
            originalPrice: Number(i.unitPrice),
            profit: Number(i.unitPrice) - Number(i.unitCost),
            image: product?.images[0]?.url ?? `/products/${slug}-1.svg`,
            tone: "amber",
            inStock: true,
          },
          quantity: i.quantity,
        };
      }),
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
