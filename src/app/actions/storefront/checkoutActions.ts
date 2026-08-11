"use server";

import { Prisma } from "@prisma/client";
import { orderService, type PlaceOrderInput } from "@/lib/services";
import { dispatchOrderTimelineNotification } from "@/lib/services/OrderNotificationService";
import type { PaymentMethod } from "@/lib/database";
import { prisma } from "@/lib/prisma";
import type { PlacedOrder } from "@/lib/checkout";
import { calculateDeliveryFee } from "@/lib/delivery/calculator";
import { resolveCoupon } from "@/lib/checkout/couponServer";
import { PrismaOrderRepository } from "@/lib/orders/PrismaOrderRepository";
import { getMediaUrl } from "@/lib/media";
import { tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { lookupResellerByCodeAction } from "@/app/actions/reseller/profileActions";
import { optionalEmailError } from "@/lib/auth/validation";

const orderRepository = new PrismaOrderRepository();

/** Looks up the order already created for this idempotency key, if any. */
async function findOrderByIdempotencyKey(idempotencyKey: string) {
  const existing = await prisma.order.findUnique({
    where: { idempotencyKey },
    select: { id: true },
  });
  if (!existing) return null;
  return orderRepository.findById(existing.id);
}

function isIdempotencyKeyConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray((error.meta as { target?: unknown })?.target) &&
    (error.meta!.target as string[]).includes("idempotencyKey")
  );
}

export interface StorefrontCheckoutInput {
  idempotencyKey?: string | null;
  /**
   * The client names only what it wants to buy. Identity is resolved from
   * the authenticated session and price/cost are resolved from the database
   * — never accepted from the client — so a tampered request can neither
   * impersonate another user nor buy at an arbitrary price.
   */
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
  /**
   * Optional customer-entered email — independent of `User.email`, since a
   * guest checkout shares one system account with no real email of its own.
   * Empty/invalid is fine; the order continues normally either way (see
   * `Order.contactEmail`).
   */
  contactEmail?: string | null;
  couponCode?: string | null;
  paymentMethod: PaymentMethod;
  /**
   * Reseller's referralCode/referralNumber/storeSlug, typed by the customer
   * at checkout. Resolved to a real Reseller.id server-side via
   * lookupResellerByCodeAction (ACTIVE resellers only) — never trusted as an
   * id directly. An unknown or inactive code just doesn't attribute; it
   * never blocks checkout, since the field is optional.
   */
  resellerCode?: string | null;
}

import { revalidatePath } from "next/cache";

export async function submitStorefrontOrderAction(input: StorefrontCheckoutInput) {
  try {
    // Idempotent replay: if this exact submission already created an order
    // (double-click, client retry after a dropped response, etc.), return
    // that order instead of creating a second one or erroring.
    if (input.idempotencyKey) {
      const existing = await findOrderByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        return { success: true as const, order: existing, orderNumber: existing.orderNumber };
      }
    }

    if (!input.items || input.items.length === 0) {
      return { success: false as const, error: "Your cart is empty." };
    }

    // Resolve a real, persisted User.id for this checkout. Order.userId and
    // Address.userId are both FK-constrained to User.id, so every checkout path
    // (guest, logged-in customer, logged-in reseller) must end up with an actual
    // database user — never a temporary placeholder like `guest_<timestamp>`.
    // Identity always comes from the verified session, never a client-supplied
    // id — that would let one account place (or view) orders as another.
    const identity = await tryGetAuthenticatedUser();
    let resolvedUserId: string;

    // Self-attribution: when the person checking out is themselves an ACTIVE
    // reseller, this order is a reseller sale by them, not an anonymous or
    // plain-customer purchase — the same as if they'd placed it from their
    // own dashboard's "Place Customer Order" form (createResellerOrderAction
    // derives reseller identity identically: session -> Reseller row ->
    // ACTIVE check). Derived from the verified session only; a
    // client-supplied resellerId is never accepted anywhere in this action.
    // A PENDING/SUSPENDED/REJECTED reseller's own purchase is deliberately
    // left unattributed (treated as an ordinary customer order) rather than
    // blocked — this is a checkout action, not the dashboard's dedicated
    // reseller order flow, so it should never refuse to sell to someone.
    let selfResellerId: string | null = null;

    if (identity) {
      resolvedUserId = identity.id;

      const ownReseller = await prisma.reseller.findUnique({
        where: { userId: identity.id },
        select: { id: true, status: true },
      });
      if (ownReseller && ownReseller.status === "ACTIVE") {
        selfResellerId = ownReseller.id;
      }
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

    // Price and cost are always resolved from the database — the client only
    // names product/variant IDs and quantities. This is what stops a
    // tampered request from checking out at an arbitrary price.
    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, status: "ACTIVE", deletedAt: null, isAvailableForCustomers: true },
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        cost: true,
        basePrice: true,
        resellerPrice: true,
        variants: {
          orderBy: { position: "asc" },
          select: { id: true, sku: true, price: true, cost: true, resellerPrice: true },
        },
      },
    });
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const resolvedItems: PlaceOrderInput["items"] = [];
    for (const item of input.items) {
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        return { success: false as const, error: "Invalid item quantity." };
      }

      const product = productMap.get(item.productId);
      if (!product) {
        return {
          success: false as const,
          error: "One or more items in your cart are no longer available.",
        };
      }

      const variant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : undefined;
      if (item.variantId && !variant) {
        return {
          success: false as const,
          error: `The selected option for ${product.name} is no longer available.`,
        };
      }

      resolvedItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productName: product.name,
        sku: variant?.sku ?? product.slug,
        unitPrice: Number(variant?.price ?? product.price),
        unitCost: Number(variant?.cost ?? product.basePrice ?? product.cost),
        quantity,
      });
    }

    // Self-attribution (resolved above from the session) always takes
    // precedence over a typed referral code — a reseller's own purchase
    // should never be attributable to a different reseller just because a
    // code happened to be entered. The code lookup below only runs when the
    // buyer isn't themselves an active reseller, and resolves the code to a
    // real Reseller.id server-side (ACTIVE resellers only) — never trusting
    // a client-supplied id either way. Deliberately NOT passed into
    // orderService.placeOrder's resellerId parameter: that branch also holds
    // a wallet security deposit against the buyer, which doesn't apply to
    // either case here (referral attribution and reseller self-checkout both
    // stay on the existing no-deposit checkout path — Phase 4B keeps that
    // business rule unchanged). Attribution is applied as a separate update
    // once the order exists.
    let resolvedResellerId: string | null = selfResellerId;
    if (!resolvedResellerId && input.resellerCode && input.resellerCode.trim()) {
      const lookup = await lookupResellerByCodeAction(input.resellerCode);
      resolvedResellerId = lookup.reseller?.id ?? null;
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
      const subtotal = resolvedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
      const resolution = await resolveCoupon(input.couponCode, subtotal);
      if (!resolution.ok) {
        return { success: false as const, error: resolution.error };
      }
      couponId = resolution.coupon.couponId;
      discountTotal = resolution.coupon.discount;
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

    // Authoritative delivery fee: resolved from the address just persisted
    // via the shared calculator, never from a client-submitted number. Any
    // fee shown during checkout is only an estimate — this is the value
    // that actually gets charged.
    const { fee: shippingTotal } = await calculateDeliveryFee(
      input.shippingAddress.district,
      input.shippingAddress.city,
    );

    // Optional — validated the same way registration validates an optional
    // email (well-formed if present, otherwise ignored rather than blocking
    // checkout). Never trusted blindly: an invalid value is simply dropped,
    // not stored.
    const rawContactEmail = input.contactEmail?.trim();
    const contactEmail =
      rawContactEmail && !optionalEmailError(rawContactEmail) ? rawContactEmail : null;

    const orderInput: PlaceOrderInput = {
      userId: resolvedUserId,
      idempotencyKey: input.idempotencyKey ?? undefined,
      items: resolvedItems,
      shippingAddressId: shippingAddressId,
      contactEmail,
      couponId,
      discountTotal,
      shippingTotal,
    };

    const result = await orderService.placeOrder(orderInput);

    // Attribute the order — to the reseller who's themselves checking out,
    // or to whoever referred it via code — after the fact, instead of
    // through placeOrder's own resellerId branch (see note above). The
    // profit basis is recalculated the same way that branch would: against
    // what the reseller pays (resellerPrice, falling back to platform cost),
    // not the platform's own cost — so reseller performance reports reflect
    // the reseller's actual margin on this order.
    if (resolvedResellerId) {
      const resellerProfit = resolvedItems.reduce((sum, item) => {
        const product = productMap.get(item.productId);
        if (!product) return sum;
        const variant = item.variantId
          ? product.variants.find((v) => v.id === item.variantId)
          : product.variants[0];
        const resellerCost = Number(variant?.resellerPrice ?? product.resellerPrice ?? product.cost);
        return sum + Math.max(0, item.unitPrice - resellerCost) * item.quantity;
      }, 0);

      await prisma.order.update({
        where: { id: result.order.id },
        data: { resellerId: resolvedResellerId, resellerProfit },
      });
      result.order.resellerId = resolvedResellerId;
      result.order.resellerProfit = resellerProfit;
    }

    // Notification dispatch (Phase 3B) — deferred until after the reseller
    // attribution above (if any) has been applied, so the dispatcher never
    // reads a stale `resellerId`. Fire-and-forget: a notification failure
    // must never affect a successful checkout.
    if (result.timelineEntryId) {
      dispatchOrderTimelineNotification({
        orderId: result.order.id,
        timelineEntryId: result.timelineEntryId,
      }).catch((error) => {
        console.error("[submitStorefrontOrderAction] Notification dispatch failed:", error);
      });
    }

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
    // A concurrent duplicate submission (e.g. a double-click that raced past
    // the pre-check above) hits the DB's unique constraint on idempotencyKey
    // instead of erroring twice — recover by returning the order the other
    // request already created.
    if (input.idempotencyKey && isIdempotencyKeyConflict(error)) {
      const existing = await findOrderByIdempotencyKey(input.idempotencyKey);
      if (existing) {
        return { success: true as const, order: existing, orderNumber: existing.orderNumber };
      }
    }

    const errMessage = error instanceof Error ? error.message : "Failed to place order. Please try again.";
    console.error("[submitStorefrontOrderAction] Error:", errMessage);
    return {
      success: false as const,
      error: errMessage,
    };
  }
}

/** Validates a coupon against the real Coupon table for the current cart subtotal. */
export async function validateCouponAction(code: string, subtotal: number) {
  return resolveCoupon(code, subtotal);
}

export async function getLatestCustomerOrderAction(): Promise<PlacedOrder | null> {
  try {
    // Requires a real session and is scoped to that user's own orders only —
    // guests fall through to the sessionStorage copy the checkout page already
    // saves locally (see OrderSuccess.tsx), so this never has to widen access
    // to satisfy the guest flow.
    const identity = await tryGetAuthenticatedUser();
    if (!identity) return null;

    const dbOrder = await prisma.order.findFirst({
      where: { userId: identity.id },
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
        images: {
          orderBy: { position: "asc" },
          take: 1,
          select: { url: true, mediaAsset: { select: { publicUrl: true } } },
        },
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
            image: (product?.images[0] ? getMediaUrl(product.images[0]) : "") || `/products/${slug}-1.svg`,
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
