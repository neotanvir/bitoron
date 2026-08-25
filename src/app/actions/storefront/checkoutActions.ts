"use server";

import { Prisma } from "@prisma/client";
import { after } from "next/server";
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
import { createHash, randomBytes } from "crypto";
import { hashPassword } from "@better-auth/utils/password";
import { createPhoneEmail, normalizePhone, optionalEmailError } from "@/lib/auth/validation";
import { validateStorefrontShipping, isValidPaymentMethod } from "@/lib/checkout/validationServer";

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
  /** When true, creates a new CUSTOMER account for guest checkouts if phone/email does not exist yet. */
  createAccount?: boolean;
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
    resellerSellingPrice?: number;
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
  let createdNewUserId: string | null = null;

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

    if (!isValidPaymentMethod(input.paymentMethod)) {
      return { success: false as const, error: "Please select a valid payment method." };
    }

    // Server-side guard (H1): this action is a public callable endpoint, so
    // the shipping/contact fields are validated here — mirroring the client
    // form's rules — BEFORE any database read or write. A tampered request can
    // no longer write empty names / non-BD phones / unbounded strings into
    // Address or User, or crash on a missing shippingAddress object.
    const shippingValidationError = validateStorefrontShipping({
      fullName: input.shippingAddress?.fullName,
      phone: input.shippingAddress?.phone,
      line1: input.shippingAddress?.line1,
      line2: input.shippingAddress?.line2,
      city: input.shippingAddress?.city,
      district: input.shippingAddress?.district,
      postcode: input.shippingAddress?.postcode,
      contactEmail: input.contactEmail,
    });
    if (shippingValidationError) {
      return { success: false as const, error: shippingValidationError.error };
    }

    // Resolve a real, persisted User.id for this checkout. Order.userId and
    // Address.userId are both FK-constrained to User.id, so every checkout path
    // (guest, logged-in customer, logged-in reseller) must end up with an actual
    // database user — never a temporary placeholder like `guest_<timestamp>`.
    // Identity always comes from the verified session, never a client-supplied
    // id — that would let one account place (or view) orders as another.
    const identity = await tryGetAuthenticatedUser();
    let resolvedUserId: string;

    const rawContactEmail = input.contactEmail?.trim();
    const contactEmail =
      rawContactEmail && !optionalEmailError(rawContactEmail) ? rawContactEmail : null;
    const normalizedPhone = normalizePhone(input.shippingAddress.phone);

    let accountCreated = false;
    let isExistingUser = false;
    // True only when the customer explicitly asked to create an account
    // *and* that phone/email already belongs to someone (any role) — the
    // signal the client uses to show "an account already exists, please log
    // in" instead of silently doing nothing.
    let accountExists = false;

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
      // Guest checkout: check if user already exists by phone or contactEmail
      const existingUser = normalizedPhone
        ? await prisma.user.findFirst({
            where: {
              OR: [
                { phone: normalizedPhone },
                ...(contactEmail ? [{ email: contactEmail }] : []),
              ],
            },
            select: { id: true },
          })
        : null;

      if (existingUser) {
        // Link order to existing user without modifying their account/role.
        // Never create a second account for a phone/email that already
        // exists under ANY role — CUSTOMER, RESELLER, ADMIN, MANAGER, or
        // SUPER_ADMIN all share the same User table.
        resolvedUserId = existingUser.id;
        isExistingUser = true;
        if (input.createAccount) {
          accountExists = true;
        }
      } else if (input.createAccount) {
        // Create new customer account safely
        const customerRole = await prisma.role.findUnique({ where: { name: "CUSTOMER" } });
        const randomPassword = randomBytes(24).toString("hex");
        const passwordHash = await hashPassword(randomPassword);

        const newUser = await prisma.$transaction(async (tx) => {
          const u = await tx.user.create({
            data: {
              name: input.shippingAddress.fullName.trim() || "Customer",
              phone: normalizedPhone,
              email: contactEmail || createPhoneEmail(normalizedPhone),
              passwordHash,
              status: "ACTIVE",
            },
          });

          await tx.account.create({
            data: {
              id: `acc_${u.id}`,
              accountId: u.id,
              providerId: "credential",
              userId: u.id,
              password: passwordHash,
            },
          });

          if (customerRole) {
            await tx.userRole.create({
              data: { userId: u.id, roleId: customerRole.id },
            });
          }

          return u;
        });

        resolvedUserId = newUser.id;
        createdNewUserId = newUser.id;
        void createdNewUserId;
        accountCreated = true;
      } else {
        // Default system guest checkout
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
    }

    const isResellerOrder = Boolean(selfResellerId);

    // Price and cost are always resolved from the database — the client only
    // names product/variant IDs and quantities. This is what stops a
    // tampered request from checking out at an arbitrary price.
    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const dbProducts = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        status: "ACTIVE",
        deletedAt: null,
        ...(isResellerOrder
          ? { AND: [{ OR: [{ isAvailableForCustomers: true }, { isAvailableForResellers: true }] }] }
          : { isAvailableForCustomers: true }),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        cost: true,
        basePrice: true,
        resellerPrice: true,
        minSellingPrice: true,
        variants: {
          orderBy: { position: "asc" },
          select: { id: true, sku: true, price: true, cost: true, resellerPrice: true },
        },
      },
    });
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    async function rollbackCreatedUser() {
      if (createdNewUserId) {
        try {
          await prisma.verification.deleteMany({
            where: { identifier: { startsWith: `checkout_setup:${createdNewUserId}:` } },
          });
          await prisma.order.deleteMany({ where: { userId: createdNewUserId } });
          await prisma.address.deleteMany({ where: { userId: createdNewUserId } });
          await prisma.account.deleteMany({ where: { userId: createdNewUserId } });
          await prisma.userRole.deleteMany({ where: { userId: createdNewUserId } });
          await prisma.user.delete({ where: { id: createdNewUserId } });
        } catch (rollbackErr) {
          console.error("[submitStorefrontOrderAction] Failed to rollback account creation:", rollbackErr);
        }
      }
    }

    const resolvedItems: PlaceOrderInput["items"] = [];
    for (const item of input.items) {
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        await rollbackCreatedUser();
        return { success: false as const, error: "Invalid item quantity." };
      }

      const product = productMap.get(item.productId);
      if (!product) {
        await rollbackCreatedUser();
        return {
          success: false as const,
          error: "One or more items in your cart are no longer available.",
        };
      }

      const variant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : undefined;
      if (item.variantId && !variant) {
        await rollbackCreatedUser();
        return {
          success: false as const,
          error: `The selected option for ${product.name} is no longer available.`,
        };
      }

      let finalUnitPrice = Number(variant?.price ?? product.price);
      let finalUnitCost = Number(variant?.cost ?? product.basePrice ?? product.cost);

      if (isResellerOrder && item.resellerSellingPrice) {
        const mspFloor = Number(product.minSellingPrice ?? variant?.price ?? product.price ?? 0);
        const requestedPrice = Number(item.resellerSellingPrice);

        if (!Number.isNaN(requestedPrice)) {
          if (requestedPrice < mspFloor) {
            await rollbackCreatedUser();
            return {
              success: false as const,
              error: `Reseller selling price (৳${requestedPrice}) for '${product.name}' cannot be less than the minimum selling price floor (৳${mspFloor}).`,
            };
          }
          finalUnitPrice = requestedPrice;
          finalUnitCost = Number(variant?.resellerPrice ?? product.resellerPrice ?? product.cost);
        }
      }

      resolvedItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productName: product.name,
        sku: variant?.sku ?? product.slug,
        unitPrice: finalUnitPrice,
        unitCost: finalUnitCost,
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
      // Per-user limit only applies to session-authenticated buyers; guests
      // (existingUser-linked, newly created, or shared-guest) pass undefined so
      // their checkout behavior is unchanged (see resolveCoupon).
      const resolution = await resolveCoupon(
        input.couponCode,
        subtotal,
        identity ? resolvedUserId : undefined,
      );
      if (!resolution.ok) {
        await rollbackCreatedUser();
        return { success: false as const, error: resolution.error };
      }
      couponId = resolution.coupon.couponId;
      discountTotal = resolution.coupon.discount;
    }

    // Authoritative delivery fee: resolved via the shared calculator from
    // the submitted address (the same values persisted below), never from a
    // client-submitted number. Any fee shown during checkout is only an
    // estimate — this is the value that actually gets charged. Kept outside
    // the transaction below so it stays short.
    const { fee: shippingTotal } = await calculateDeliveryFee(
      input.shippingAddress.district,
      input.shippingAddress.city,
    );

    // BTR-024 unified checkout transaction: address creation, order
    // creation (order number, coupon usage, inventory deduction, order +
    // items + timeline), the security-deposit hold, and reseller attribution
    // all commit atomically — one failed operation rolls back all of them
    // (Address, Order, OrderItems, inventory, wallet ledger). Reads
    // (identity, products, coupon resolution) stay outside the transaction.
    const result = await prisma.$transaction(async (tx) => {
      const addressRecord = await tx.address.create({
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

      const orderInput: PlaceOrderInput = {
        userId: resolvedUserId,
        idempotencyKey: input.idempotencyKey ?? undefined,
        items: resolvedItems,
        shippingAddressId: addressRecord.id,
        contactEmail,
        couponId,
        discountTotal,
        shippingTotal,
        paymentMethod: input.paymentMethod,
      };

      const placed = await orderService.placeOrder(orderInput, tx);

      // Attribute the order — to the reseller who's themselves checking
      // out, or to whoever referred it via code — inside the same
      // transaction, instead of through placeOrder's own resellerId branch
      // (see note above). The profit basis is recalculated the same way
      // that branch would: against what the reseller pays (resellerPrice,
      // falling back to platform cost), not the platform's own cost — so
      // reseller performance reports reflect the reseller's actual margin
      // on this order.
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

        await tx.order.update({
          where: { id: placed.order.id },
          data: { resellerId: resolvedResellerId, resellerProfit },
        });
        placed.order.resellerId = resolvedResellerId;
        placed.order.resellerProfit = resellerProfit;
      }

      return placed;
    });

    // Notification dispatch (Phase 3B) — deferred until after the reseller
    // attribution above (if any) has been applied, so the dispatcher never
    // reads a stale `resellerId`. Scheduled via `after()` so it runs once the
    // response has already been sent back to the customer (SMTP/SMS latency
    // no longer sits in the checkout critical path), while still being
    // guaranteed to run before the function instance is torn down — unlike a
    // bare un-awaited call, which can be cut off mid-flight. Order creation,
    // inventory deduction, and timeline creation above are all unaffected —
    // this only defers the notification side effect. A notification failure
    // must never affect a successful checkout, so it's still just logged.
    if (result.timelineEntryId) {
      const orderId = result.order.id;
      const timelineEntryId = result.timelineEntryId;
      after(() =>
        dispatchOrderTimelineNotification({ orderId, timelineEntryId }).catch((error) => {
          console.error("[submitStorefrontOrderAction] Notification dispatch failed:", error);
        }),
      );
    }

    let rawSetupToken: string | undefined;
    if (accountCreated && createdNewUserId) {
      rawSetupToken = randomBytes(32).toString("hex");
      const setupTokenHash = createHash("sha256").update(rawSetupToken).digest("hex");
      await prisma.verification.create({
        data: {
          identifier: `checkout_setup:${createdNewUserId}:${result.order.id}`,
          value: setupTokenHash,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes expiration
        },
      });
    }

    try {
      revalidatePath("/", "layout");
      revalidatePath("/admin/orders");
      revalidatePath("/admin");
      revalidatePath("/reseller");
    } catch {
      // Best effort revalidation — ignore errors outside Next.js request context
    }

    return {
      success: true as const,
      order: result.order,
      orderNumber: result.order.orderNumber,
      accountCreated,
      isExistingUser,
      accountExists,
      userPhone: normalizedPhone,
      setupToken: rawSetupToken,
    };
  } catch (error: unknown) {
    // Rollback atomic account creation and setup tokens if order placement failed
    if (createdNewUserId) {
      try {
        await prisma.verification.deleteMany({
          where: { identifier: { startsWith: `checkout_setup:${createdNewUserId}:` } },
        });
        await prisma.order.deleteMany({ where: { userId: createdNewUserId } });
        await prisma.address.deleteMany({ where: { userId: createdNewUserId } });
        await prisma.account.deleteMany({ where: { userId: createdNewUserId } });
        await prisma.userRole.deleteMany({ where: { userId: createdNewUserId } });
        await prisma.user.delete({ where: { id: createdNewUserId } });
      } catch (rollbackErr) {
        console.error("[submitStorefrontOrderAction] Failed to rollback account creation:", rollbackErr);
      }
    }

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

    // A raw Prisma unique-constraint error (e.g. two near-simultaneous
    // checkouts entering the same phone) would otherwise surface a technical
    // message like "Unique constraint failed on the fields: (`phone`)"
    // straight to the customer.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = (error.meta as { target?: unknown })?.target;
      const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");
      if (targetStr.includes("phone") || targetStr.includes("email")) {
        console.error("[submitStorefrontOrderAction] Error:", error.message);
        return {
          success: false as const,
          error: "An account already exists with this phone number. Please log in to continue.",
        };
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

export interface SetCheckoutAccountPasswordInput {
  orderNumber: string;
  phone: string;
  password: string;
  confirmPassword: string;
  setupToken: string;
}

export async function setCheckoutAccountPasswordAction(
  input: SetCheckoutAccountPasswordInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const { orderNumber, phone, password, confirmPassword, setupToken } = input;

    if (!setupToken || typeof setupToken !== "string" || !setupToken.trim()) {
      return { success: false, error: "Valid setup token is required." };
    }
    if (!password || password.length < 8) {
      return { success: false, error: "Password must be at least 8 characters long." };
    }
    if (password !== confirmPassword) {
      return { success: false, error: "Passwords do not match." };
    }

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) {
      return { success: false, error: "Invalid phone number." };
    }

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { user: true },
    });

    if (!order || !order.user || normalizePhone(order.user.phone) !== normalizedPhone) {
      return { success: false, error: "Order or account matching this phone number was not found." };
    }

    // Compute token hash to match server-side sha256 storage
    const setupTokenHash = createHash("sha256").update(setupToken.trim()).digest("hex");
    const identifier = `checkout_setup:${order.user.id}:${order.id}`;

    // Verify token exists, matches, and is unexpired
    const verificationRecord = await prisma.verification.findFirst({
      where: {
        identifier,
        value: setupTokenHash,
        expiresAt: { gt: new Date() },
      },
    });

    if (!verificationRecord) {
      return {
        success: false,
        error: "Invalid or expired password setup token. Please try logging in or resetting your password.",
      };
    }

    const passwordHash = await hashPassword(password);

    // Atomically set password AND delete token (making token strictly single-use)
    await prisma.$transaction([
      prisma.user.update({
        where: { id: order.user.id },
        data: { passwordHash },
      }),
      prisma.account.updateMany({
        where: { userId: order.user.id, providerId: "credential" },
        data: { password: passwordHash },
      }),
      prisma.verification.delete({
        where: { id: verificationRecord.id },
      }),
    ]);

    return { success: true };
  } catch (error) {
    console.error("[setCheckoutAccountPasswordAction] Error setting password:", error);
    return { success: false, error: "Failed to set password. Please try again." };
  }
}

/** Validates a coupon against the real Coupon table for the current cart subtotal. */
export async function validateCouponAction(code: string, subtotal: number) {
  // Resolve the session so the per-user redemption limit is enforced at apply
  // time too — an authenticated customer who exhausted their quota sees the
  // rejection in the coupon box instead of at Place Order.
  const identity = await tryGetAuthenticatedUser();
  return resolveCoupon(code, subtotal, identity?.id);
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

export interface CartInventoryValidationItemInput {
  productId: string;
  variantId?: string | null;
  quantity: number;
}

export interface CartInventoryIssue {
  productId: string;
  variantId?: string | null;
  productName: string;
  requestedQuantity: number;
  availableQuantity: number;
  isOutOfStock: boolean;
  isInsufficient: boolean;
  reason: "NOT_FOUND" | "INACTIVE" | "VARIANT_NOT_FOUND" | "OUT_OF_STOCK" | "INSUFFICIENT_STOCK";
  message: string;
}

export interface CartInventoryValidationResult {
  success: boolean;
  valid: boolean;
  issues: CartInventoryIssue[];
}

/**
 * Lightweight, non-mutating server action to revalidate client cart items
 * against live PostgreSQL database inventory before checkout.
 * Detects: deleted/missing products, inactive products, missing variants,
 * zero stock, and requested quantity exceeding available stock.
 */
export async function validateCartInventoryAction(
  items: CartInventoryValidationItemInput[]
): Promise<CartInventoryValidationResult> {
  try {
    if (!Array.isArray(items) || items.length === 0) {
      return { success: true, valid: true, issues: [] };
    }

    const productIds = [...new Set(items.map((i) => i.productId).filter(Boolean))];
    if (productIds.length === 0) {
      return { success: true, valid: true, issues: [] };
    }

    const identity = await tryGetAuthenticatedUser();
    let isReseller = false;
    if (identity) {
      const ownReseller = await prisma.reseller.findUnique({
        where: { userId: identity.id },
        select: { status: true },
      });
      if (ownReseller && ownReseller.status === "ACTIVE") {
        isReseller = true;
      }
    }

    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, deletedAt: null },
      select: {
        id: true,
        name: true,
        status: true,
        isAvailableForCustomers: true,
        isAvailableForResellers: true,
        variants: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            name: true,
            sku: true,
            inventory: {
              select: {
                quantity: true,
                reserved: true,
              },
            },
          },
        },
      },
    });

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    const issues: CartInventoryIssue[] = [];

    for (const item of items) {
      const requestedQuantity = Math.max(1, Number(item.quantity) || 1);
      const product = productMap.get(item.productId);

      if (!product) {
        issues.push({
          productId: item.productId,
          variantId: item.variantId,
          productName: "Selected Product",
          requestedQuantity,
          availableQuantity: 0,
          isOutOfStock: true,
          isInsufficient: false,
          reason: "NOT_FOUND",
          message: "This product is no longer available.",
        });
        continue;
      }

      const isAvailable = isReseller
        ? Boolean(product.isAvailableForCustomers || product.isAvailableForResellers)
        : Boolean(product.isAvailableForCustomers);

      if (product.status !== "ACTIVE" || !isAvailable) {
        issues.push({
          productId: product.id,
          variantId: item.variantId,
          productName: product.name,
          requestedQuantity,
          availableQuantity: 0,
          isOutOfStock: true,
          isInsufficient: false,
          reason: "INACTIVE",
          message: `"${product.name}" is currently unavailable for purchase.`,
        });
        continue;
      }

      // Resolve variant
      const variant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : product.variants[0];

      if (item.variantId && !variant) {
        issues.push({
          productId: product.id,
          variantId: item.variantId,
          productName: product.name,
          requestedQuantity,
          availableQuantity: 0,
          isOutOfStock: true,
          isInsufficient: false,
          reason: "VARIANT_NOT_FOUND",
          message: `The selected option for "${product.name}" is no longer available.`,
        });
        continue;
      }

      // Calculate available quantity
      const inv = variant?.inventory;
      const availableQuantity = inv ? Math.max(0, (inv.quantity || 0) - (inv.reserved || 0)) : 0;

      if (availableQuantity === 0) {
        issues.push({
          productId: product.id,
          variantId: variant?.id ?? null,
          productName: product.name,
          requestedQuantity,
          availableQuantity: 0,
          isOutOfStock: true,
          isInsufficient: false,
          reason: "OUT_OF_STOCK",
          message: `"${product.name}" is currently out of stock.`,
        });
      } else if (requestedQuantity > availableQuantity) {
        issues.push({
          productId: product.id,
          variantId: variant?.id ?? null,
          productName: product.name,
          requestedQuantity,
          availableQuantity,
          isOutOfStock: false,
          isInsufficient: true,
          reason: "INSUFFICIENT_STOCK",
          message: `Only ${availableQuantity} ${availableQuantity === 1 ? "unit" : "units"} available for "${product.name}" (Requested: ${requestedQuantity}).`,
        });
      }
    }

    return {
      success: true,
      valid: issues.length === 0,
      issues,
    };
  } catch (err) {
    console.error("[validateCartInventoryAction] Error:", err);
    return {
      success: false,
      valid: false,
      issues: [
        {
          productId: "",
          productName: "Cart Items",
          requestedQuantity: 0,
          availableQuantity: 0,
          isOutOfStock: false,
          isInsufficient: false,
          reason: "NOT_FOUND",
          message: "Failed to validate inventory. Please try again.",
        },
      ],
    };
  }
}

