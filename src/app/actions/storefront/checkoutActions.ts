"use server";

import { orderService, type PlaceOrderInput } from "@/lib/services";
import { eventBus } from "@/lib/events/eventBus";
import type { PaymentMethod } from "@/lib/database";

export interface StorefrontCheckoutInput {
  userId?: string | null;
  resellerId?: string | null;
  idempotencyKey?: string | null;
  items: Array<{
    productId: string;
    variantId?: string | null;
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

export async function submitStorefrontOrderAction(input: StorefrontCheckoutInput) {
  try {
    const effectiveUserId = input.userId || `guest_${Date.now()}`;

    const orderInput: PlaceOrderInput = {
      userId: effectiveUserId,
      resellerId: input.resellerId ?? undefined,
      items: input.items.map((i) => ({
        productId: i.productId,
        productName: `Product ${i.productId}`,
        unitPrice: 0,
        unitCost: 0,
        quantity: i.quantity,
      })),
      shippingAddressId: input.shippingAddress.line1,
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

    return {
      success: true as const,
      order: result.order,
      orderNumber: result.order.orderNumber,
    };
  } catch (error: unknown) {
    const errMessage = error instanceof Error ? error.message : "Failed to place order. Please try again.";
    return {
      success: false as const,
      error: errMessage,
    };
  }
}
