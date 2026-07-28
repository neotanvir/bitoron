"use server";

import { orderService, type PlaceOrderInput } from "@/lib/services/orderService";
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
      resellerId: input.resellerId ?? null,
      idempotencyKey: input.idempotencyKey ?? `checkout_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      items: input.items,
      shippingAddress: input.shippingAddress,
      couponCode: input.couponCode ?? null,
      paymentMethod: input.paymentMethod,
    };

    const result = await orderService.placeOrder(orderInput);

    await eventBus.publish(
      "ORDER_PLACED",
      {
        orderId: result.order.id,
        orderNumber: result.orderNumber,
        grandTotal: result.order.grandTotal,
        paymentMethod: input.paymentMethod,
      },
      effectiveUserId
    );

    return {
      success: true as const,
      order: result.order,
      orderNumber: result.orderNumber,
    };
  } catch (error: unknown) {
    const errMessage = error instanceof Error ? error.message : "Failed to place order. Please try again.";
    return {
      success: false as const,
      error: errMessage,
    };
  }
}
