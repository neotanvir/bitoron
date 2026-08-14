"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/serverAuth";
import { isPhoneEmail, normalizePhone, phoneError } from "@/lib/auth/validation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { Prisma } from "@prisma/client";

export interface OwnProfileData {
  id: string;
  name: string;
  phone: string;
  /** `null` for phone-only accounts — the internal sentinel email is never exposed. */
  email: string | null;
  emailVerified: boolean;
}

function handleActionError(error: unknown, fallbackMessage: string): { success: false; error: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = error.meta?.target;
    const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");
    if (targetStr.includes("phone")) return { success: false, error: "That phone number is already in use." };
    return { success: false, error: "That value is already in use." };
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { success: false, error: message };
}

/**
 * Loads the signed-in user's own name/phone/email — role-agnostic, scoped
 * strictly to `identity.id`. Backs the shared PersonalInfoForm rendered on
 * `/profile`, `/admin/settings/profile`, and `/reseller/settings`.
 */
export async function getOwnProfileAction(): Promise<{
  success: boolean;
  profile: OwnProfileData | null;
  error?: string;
}> {
  try {
    const identity = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: identity.id },
      select: { id: true, name: true, phone: true, email: true, emailVerified: true },
    });
    if (!user) {
      return { success: false, profile: null, error: "User not found." };
    }
    return {
      success: true,
      profile: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: isPhoneEmail(user.email) ? null : user.email,
        emailVerified: user.emailVerified,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load profile.";
    return { success: false, profile: null, error: message };
  }
}

/**
 * Updates the signed-in user's own name/phone. Never touches `email` —
 * email changes go through Better Auth's verification-gated `changeEmail`
 * flow instead (see `betterAuth.ts`'s `user.changeEmail` config), never an
 * instant write. Scoped to `where: { id: identity.id }` — a user can only
 * ever edit their own record through this action, regardless of role.
 */
export async function updateOwnProfileAction(input: {
  name: string;
  phone: string;
}): Promise<{ success: boolean; profile?: OwnProfileData; error?: string }> {
  try {
    const identity = await requireAuth();

    const name = input.name.trim();
    if (!name) return { success: false, error: "Name is required." };

    // Same validation the registration/checkout forms already use — rejects
    // empty/malformed input before it ever reaches the unique `phone`
    // column, and normalizes to the canonical local form (`01XXXXXXXXX`) so
    // this write path can't reintroduce a format mismatch against the
    // account's canonical phone (see checkoutActions.ts's existing-user
    // lookup, which depends on every write path agreeing on one format).
    const phoneValidationError = phoneError(input.phone);
    if (phoneValidationError) return { success: false, error: phoneValidationError };
    const phone = normalizePhone(input.phone);

    const updated = await prisma.user.update({
      where: { id: identity.id },
      data: { name, phone },
      select: { id: true, name: true, phone: true, email: true, emailVerified: true },
    });

    // A raw Prisma write bypasses Better Auth, so its 5-minute session
    // cookie cache would keep serving the OLD name from
    // `auth.api.getSession()` — the header account dropdown would stay
    // stale after saving. Deleting the cookie makes getSession fall back
    // to the DB, so the client-side `refreshSession()`
    // PersonalInfoForm already calls picks up the new name immediately.
    // Both names are required: Better Auth prefixes its cookies with
    // `__Secure-` when the baseURL is https (production), but not for
    // local http — deleting only the unprefixed name was a silent no-op
    // in production. Better Auth READS prefix-tolerantly, so clearing
    // both covers every environment (same pattern as middleware.ts).
    const cookieStore = await cookies();
    cookieStore.delete("better-auth.session_data");
    cookieStore.delete("__Secure-better-auth.session_data");

    revalidatePath("/profile");
    revalidatePath("/admin/settings/profile");
    revalidatePath("/reseller/settings");

    return {
      success: true,
      profile: {
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        email: isPhoneEmail(updated.email) ? null : updated.email,
        emailVerified: updated.emailVerified,
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to update profile.");
  }
}

export interface CustomerOrderItemData {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  imageUrl?: string | null;
  slug?: string | null;
}

export interface CustomerOrderData {
  id: string;
  orderNumber: string;
  status: string;
  financialStatus: string;
  grandTotal: number;
  subtotal: number;
  shippingTotal: number;
  discountTotal: number;
  placedAt: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2?: string | null;
    city: string;
    district: string;
    postcode?: string | null;
  } | null;
  items: CustomerOrderItemData[];
  courierName?: string | null;
  trackingNumber?: string | null;
  courierStatus?: string | null;
}

/**
 * Loads order history for the currently authenticated user only.
 * Hardcoded server-side to `where: { userId: identity.id }` — a customer can
 * NEVER query or view another user's orders regardless of inputs.
 */
export async function getCustomerOrdersAction(): Promise<{
  success: boolean;
  orders: CustomerOrderData[];
  error?: string;
}> {
  try {
    const identity = await requireAuth();

    const dbOrders = await prisma.order.findMany({
      where: { userId: identity.id },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        shippingAddress: true,
        courierTrackings: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    const productIds = [...new Set(dbOrders.flatMap((o) => o.items.map((i) => i.productId)))];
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
    const productMap = new Map(products.map((p) => [p.id, p]));

    const orders: CustomerOrderData[] = dbOrders.map((o) => {
      const latestTracking = o.courierTrackings[0];
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        financialStatus: o.financialStatus,
        grandTotal: Number(o.grandTotal),
        subtotal: Number(o.subtotal),
        shippingTotal: Number(o.shippingTotal),
        discountTotal: Number(o.discountTotal),
        placedAt: (o.placedAt || o.createdAt).toISOString(),
        shippingAddress: o.shippingAddress
          ? {
              fullName: o.shippingAddress.fullName,
              phone: o.shippingAddress.phone,
              line1: o.shippingAddress.line1,
              line2: o.shippingAddress.line2,
              city: o.shippingAddress.city,
              district: o.shippingAddress.district,
              postcode: o.shippingAddress.postcode,
            }
          : null,
        items: o.items.map((i) => {
          const product = productMap.get(i.productId);
          const imgUrl = product?.images[0]?.mediaAsset?.publicUrl || product?.images[0]?.url || null;
          return {
            id: i.id,
            productId: i.productId,
            productName: i.productName,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice),
            lineTotal: Number(i.lineTotal),
            imageUrl: imgUrl,
            slug: product?.slug || null,
          };
        }),
        courierName: latestTracking?.courierName || null,
        trackingNumber: latestTracking?.trackingNumber || null,
        courierStatus: latestTracking?.status || null,
      };
    });

    return { success: true, orders };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load customer orders.";
    return { success: false, orders: [], error: message };
  }
}

