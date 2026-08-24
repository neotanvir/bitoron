"use server";

import { OrderService, orderService } from "@/lib/services";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { dispatchOrderTimelineNotification } from "@/lib/services/OrderNotificationService";
import { requireRole } from "@/lib/auth/serverAuth";
import type { OrderStatus } from "@/lib/database";
import type { AdminOrder, AdminOrderStatus } from "@/lib/admin/store";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { formatDate } from "@/lib/admin/format";
import { calculateDeliveryFee } from "@/lib/delivery/calculator";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { resolveResellerSecurityDeposit } from "@/lib/reseller/depositSettings";
import { sendEmail } from "@/lib/email/service";
import { depositApprovedTemplate } from "@/lib/email/templates/depositApproved";
import { depositRejectedTemplate } from "@/lib/email/templates/depositRejected";
import { isPhoneEmail, emailError, normalizePhone } from "@/lib/auth/validation";
import { formatTaka } from "@/lib/format";

function mapPrismaOrderToAdminOrder(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  o: any,
  depositStatusByResellerId?: Map<string, "PENDING" | "VERIFIED">,
  requiredDepositByResellerId?: Map<string, number>,
): AdminOrder {
  const addressStr = o.shippingAddress
    ? [
        o.shippingAddress.line1,
        o.shippingAddress.line2,
        o.shippingAddress.city,
        o.shippingAddress.district,
        o.shippingAddress.postcode,
      ]
        .filter(Boolean)
        .join(", ")
    : "No address provided";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const latestTracking = (o.courierTrackings || [])[0] as any;
  const noteLines: string[] = (o.notes || []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (n: any) =>
      `[${formatDate(new Date(n.createdAt))}] ${n.authorRole === "RESELLER" ? "Reseller" : "Admin"}${n.isPrivate ? " (internal)" : ""}: ${n.note}`,
  );
  if (o.couponId) noteLines.push(`Coupon: ${o.couponId}`);

  return {
    id: o.id,
    orderNumber: o.orderNumber,
    source: o.resellerId ? "RESELLER" : "WEBSITE",
    customerId: o.userId || null,
    customerName: o.shippingAddress?.fullName || o.user?.name || "Guest",
    phone: o.shippingAddress?.phone || o.user?.phone || "—",
    email:
      o.contactEmail ||
      (o.user?.email && o.user.email !== "guest@bitoron.bd" ? o.user.email : undefined),
    address: addressStr,
    billingAddress: addressStr,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (o.items || []).map((i: any) => ({
      id: i.id,
      productId: i.productId || null,
      name: i.productName,
      sku: i.sku || i.productId || null,
      quantity: i.quantity,
      price: Number(i.unitPrice),
      discount: 0,
    })),
    shippingCharge: Number(o.shippingTotal || 0),
    courier: latestTracking?.courierName ?? "",
    trackingNumber: latestTracking?.trackingNumber ?? undefined,
    paymentMethod: "COD",
    paymentStatus: o.status === "DELIVERED" ? "PAID" : "PENDING",
    status: (o.status as AdminOrderStatus) || "PENDING",
    notes: noteLines.join("\n"),
    resellerId: o.resellerId || null,
    resellerName:
      o.reseller?.user?.name ||
      o.reseller?.storeName ||
      (o.resellerId ? (o.reseller?.referralNumber || o.reseller?.referralCode || "Reseller") : null),
    resellerStoreName: o.reseller?.storeName || null,
    resellerCode: o.reseller?.referralNumber || o.reseller?.referralCode || null,
    resellerPhone: o.reseller?.user?.phone ?? null,
    resellerEmail:
      o.reseller?.user?.email && !isPhoneEmail(o.reseller.user.email) ? o.reseller.user.email : null,
    depositStatus: o.resellerId ? (depositStatusByResellerId?.get(o.resellerId) ?? "PENDING") : null,
    requiredSecurityDeposit: o.resellerId
      ? (requiredDepositByResellerId?.get(o.resellerId) ?? null)
      : null,
    depositProofStatus: o.depositProofStatus ?? null,
    depositProofUrl: o.depositProofUrl ?? null,
    depositProofNote: o.depositProofNote ?? null,
    depositProofRemarks: o.depositProofRemarks ?? null,
    financialStatus: o.financialStatus ?? null,
    deliveryCost: o.deliveryCost != null ? Number(o.deliveryCost) : null,
    depositRefund: o.depositRefund != null ? Number(o.depositRefund) : null,
    createdAt: (o.createdAt || o.placedAt || new Date()).toISOString(),
    updatedAt: (o.updatedAt || new Date()).toISOString(),
  };
}

const ORDER_INCLUDE = {
  items: true,
  user: { select: { id: true, name: true, email: true, phone: true } },
  shippingAddress: true,
  reseller: { include: { user: { select: { name: true, email: true, phone: true } } } },
  courierTrackings: { orderBy: { createdAt: "desc" as const }, take: 1 },
  notes: { orderBy: { createdAt: "desc" as const } },
};

/**
 * Read-only for the admin branch — accessible by ADMIN, SUPER_ADMIN, and
 * MANAGER (Phase 2C-A: MANAGER's operational read-only slice). This action
 * has no write path; every order mutation lives in separate, still
 * ADMIN/SUPER_ADMIN-only actions below.
 */
export async function getAdminOrdersAction(filter?: {
  resellerId?: string;
  customerId?: string;
  status?: string;
  district?: string;
  city?: string;
}): Promise<AdminOrder[]> {
  const requester = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER", "RESELLER", "CUSTOMER"]);
  const isAdmin =
    requester.roles.includes("ADMIN") ||
    requester.roles.includes("SUPER_ADMIN") ||
    requester.roles.includes("MANAGER");

  const where: Record<string, unknown> = {};
  if (isAdmin) {
    // Only admins may query by an arbitrary reseller/customer id.
    if (filter?.resellerId) where.resellerId = filter.resellerId;
    if (filter?.customerId) where.userId = filter.customerId;
  } else if (requester.roles.includes("RESELLER")) {
    // Non-admin callers are always scoped to their own data, regardless of
    // what filter values they pass in — this is a server action, callable
    // directly, not just from the admin UI these roles can't reach.
    const reseller = await prisma.reseller.findUnique({ where: { userId: requester.id } });
    where.resellerId = reseller?.id ?? "__none__";
  } else {
    where.userId = requester.id;
  }
  if (filter?.status) where.status = filter.status;

  if (filter?.district || filter?.city) {
    const addressWhere: Record<string, unknown> = {};
    if (filter?.district) {
      addressWhere.district = { equals: filter.district, mode: "insensitive" };
    }
    if (filter?.city) {
      addressWhere.city = { equals: filter.city, mode: "insensitive" };
    }
    where.shippingAddress = addressWhere;
  }

  const dbOrders = await prisma.order.findMany({
    where,
    include: ORDER_INCLUDE,
    orderBy: { createdAt: "desc" },
  });

  // Resolve each distinct attributing reseller's deposit-funded status and
  // required floor once (not per order) — read-only wallet projection, same
  // resolver the checkout success page uses, never touches the ledger.
  const resellerIds = [...new Set(dbOrders.map((o) => o.resellerId).filter((id): id is string => Boolean(id)))];
  const depositStatusByResellerId = new Map<string, "PENDING" | "VERIFIED">();
  const requiredDepositByResellerId = new Map<string, number>();
  if (resellerIds.length > 0) {
    const resellers = await prisma.reseller.findMany({
      where: { id: { in: resellerIds } },
      select: { id: true, userId: true, securityDepositOverride: true },
    });
    await Promise.all(
      resellers.map(async (r) => {
        const [required, projection] = await Promise.all([
          resolveResellerSecurityDeposit(
            r.securityDepositOverride != null ? Number(r.securityDepositOverride) : null,
          ),
          walletProjectionService.getProjectedBalance(r.userId),
        ]);
        requiredDepositByResellerId.set(r.id, required);
        depositStatusByResellerId.set(r.id, projection.totalBalance >= required ? "VERIFIED" : "PENDING");
      }),
    );
  }

  // Notes are the admin<->reseller conversation channel — `isPrivate: false`
  // means "visible to the reseller", never "visible to the customer". A
  // customer (or any other non-admin, non-reseller caller) calling this
  // action directly must get no note content at all, regardless of privacy
  // flag; only a reseller viewing their own order sees the non-private ones.
  const isReseller = !isAdmin && requester.roles.includes("RESELLER");
  const scopedOrders = isAdmin
    ? dbOrders
    : isReseller
      ? dbOrders.map((o) => ({ ...o, notes: o.notes.filter((n) => !n.isPrivate) }))
      : dbOrders.map((o) => ({ ...o, notes: [] }));

  return scopedOrders.map((o) =>
    mapPrismaOrderToAdminOrder(o, depositStatusByResellerId, requiredDepositByResellerId),
  );
}

export async function updateOrderStatusAction(input: {
  orderId: string;
  newStatus: OrderStatus;
}) {
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  const result = await OrderService.updateOrderStatus(input.orderId, input.newStatus, admin.id);

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "ORDER_STATUS_CHANGED",
    targetType: "Order",
    targetId: input.orderId,
    remarks: `Status changed to ${input.newStatus}`,
  });

  // Notification dispatch (Phase 3B): OrderService.updateOrderStatus already
  // triggers it, keyed to the real OrderTimeline row it just wrote — no
  // longer duplicated here via eventBus.publish (that second, independent
  // trigger for DELIVERED was the root cause of the double-notification bug
  // identified in the Phase 3A audit; CANCELLED never had a subscriber at
  // all, so removing it here has no behavioral effect beyond deleting dead
  // code).

  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  revalidatePath("/reseller");
  return result.order;
}

export interface CreateAdminOrderInput {
  customerId?: string | null;
  customerName: string;
  phone: string;
  email?: string | null;
  shippingAddress: {
    line1: string;
    line2?: string | null;
    city: string;
    district: string;
    postcode: string;
  };
  items: Array<{
    productId: string;
    productName: string;
    unitPrice: number;
    quantity: number;
  }>;
  /** Real Reseller.id — attributes the order and applies MSP/security-deposit rules, same as the reseller panel. */
  resellerId?: string | null;
}

/**
 * Creates an order from the admin panel. Deliberately thin: it only resolves
 * the customer and shipping address, then hands off to the exact same
 * orderService.placeOrder pipeline customer and reseller checkout already
 * use — so MSP floor checks and atomic inventory deduction apply identically
 * here, with no separate "admin" code path to drift out of sync.
 */
export async function createAdminOrderAction(
  input: CreateAdminOrderInput,
): Promise<{ success: boolean; orderId?: string; orderNumber?: string; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (!input.customerName?.trim() || !input.phone?.trim()) {
      return { success: false, error: "Customer name and phone are required." };
    }
    if (
      !input.shippingAddress?.line1?.trim() ||
      !input.shippingAddress?.district?.trim() ||
      !input.shippingAddress?.city?.trim()
    ) {
      return { success: false, error: "Shipping address, district, and city/upazila are required." };
    }
    if (!input.items || input.items.length === 0) {
      return { success: false, error: "At least one item is required." };
    }

    let resolvedUserId: string;
    if (input.customerId) {
      const existing = await prisma.user.findUnique({ where: { id: input.customerId } });
      if (!existing) return { success: false, error: "Selected customer not found." };
      resolvedUserId = existing.id;
    } else {
      // Normalized to the same canonical local form every other write path
      // uses (checkout, self-registration), so this lookup/create catches
      // the same real-world number regardless of +880/880/0 prefix.
      const normalizedPhone = normalizePhone(input.phone.trim());
      const existingByPhone = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
      resolvedUserId = existingByPhone
        ? existingByPhone.id
        : (
            await prisma.user.create({
              data: {
                name: input.customerName.trim(),
                phone: normalizedPhone,
                email: input.email?.trim() || null,
                status: "ACTIVE",
              },
            })
          ).id;
    }

    const address = await prisma.address.create({
      data: {
        userId: resolvedUserId,
        fullName: input.customerName.trim(),
        phone: input.phone.trim(),
        line1: input.shippingAddress.line1.trim(),
        line2: input.shippingAddress.line2?.trim() || null,
        city: input.shippingAddress.city.trim(),
        district: input.shippingAddress.district.trim(),
        postcode: input.shippingAddress.postcode?.trim() || "1000",
        type: "SHIPPING",
      },
    });

    // Same shared calculator storefront checkout uses — an admin-created
    // order must charge the same district-based fee a customer would see.
    const { fee: shippingTotal } = await calculateDeliveryFee(
      input.shippingAddress.district,
      input.shippingAddress.city,
    );

    // Resolve real unitCost from the catalog instead of hardcoding 0 (which
    // made every admin-created order's profit/unitProfit report as the full
    // selling price). Reseller-attributed orders cost against resellerPrice
    // (what the reseller pays); direct orders cost against the platform's
    // own basePrice/cost — same split orderService.placeOrder applies.
    const costProductIds = [...new Set(input.items.map((i) => i.productId))];
    const costProducts = await prisma.product.findMany({
      where: { id: { in: costProductIds } },
      select: { id: true, cost: true, basePrice: true, resellerPrice: true },
    });
    const costProductMap = new Map(costProducts.map((p) => [p.id, p]));
    const isResellerOrder = Boolean(input.resellerId);

    const trimmedEmail = input.email?.trim();
    const contactEmail = trimmedEmail && !emailError(trimmedEmail) ? trimmedEmail : null;

    const result = await orderService.placeOrder({
      userId: resolvedUserId,
      resellerId: input.resellerId ?? undefined,
      contactEmail,
      items: input.items.map((i) => {
        const product = costProductMap.get(i.productId);
        const unitCost = !product
          ? 0
          : isResellerOrder
            ? Number(product.resellerPrice ?? product.cost)
            : Number(product.basePrice || product.cost);
        return {
          productId: i.productId,
          productName: i.productName,
          unitPrice: i.unitPrice,
          unitCost,
          quantity: i.quantity,
        };
      }),
      shippingAddressId: address.id,
      shippingTotal,
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "ORDER_CREATED_BY_ADMIN",
      targetType: "Order",
      targetId: result.order.id,
      remarks: `Order ${result.order.orderNumber} created by admin for ${input.customerName}`,
    });

    // Notification dispatch (Phase 3B) — resellerId (if any) is already set
    // at creation time for admin-created orders (unlike storefront checkout),
    // so no post-processing race here; safe to dispatch immediately.
    if (result.timelineEntryId) {
      dispatchOrderTimelineNotification({
        orderId: result.order.id,
        timelineEntryId: result.timelineEntryId,
      }).catch((error) => {
        console.error("[createAdminOrderAction] Notification dispatch failed:", error);
      });
    }

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    if (input.resellerId) revalidatePath("/reseller");

    return { success: true, orderId: result.order.id, orderNumber: result.order.orderNumber };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create order.";
    return { success: false, error: message };
  }
}

export interface UpdateAdminOrderDetailsInput {
  orderId: string;
  status?: OrderStatus;
  courierName?: string | null;
  trackingNumber?: string | null;
  note?: string | null;
  /** When true, the note is shared with the reseller's order thread instead of staying admin-internal-only. */
  noteVisibleToReseller?: boolean;
}

/**
 * Updates only what's safe to change after an order exists: status, courier
 * assignment, tracking number, and internal notes. Items, prices, and the
 * customer are immutable once an order is created.
 */
export async function updateAdminOrderDetailsAction(
  input: UpdateAdminOrderDetailsInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const existing = await prisma.order.findUnique({ where: { id: input.orderId } });
    if (!existing) {
      return { success: false, error: "Order not found." };
    }

    if (input.status && input.status !== existing.status) {
      // Reuses updateOrderStatusAction so the state-machine validation,
      // ledger consume/release, audit log, and notifications all run exactly
      // as they do everywhere else — no separate status-change logic here.
      await updateOrderStatusAction({ orderId: input.orderId, newStatus: input.status });
    }

    const courierName = input.courierName?.trim();
    const trackingNumber = input.trackingNumber?.trim();
    if (courierName || trackingNumber) {
      const latest = await prisma.courierTracking.findFirst({
        where: { orderId: input.orderId },
        orderBy: { createdAt: "desc" },
      });
      if (latest) {
        await prisma.courierTracking.update({
          where: { id: latest.id },
          data: {
            courierName: courierName || latest.courierName,
            trackingNumber: trackingNumber || latest.trackingNumber,
          },
        });
      } else {
        await prisma.courierTracking.create({
          data: {
            orderId: input.orderId,
            courierName: courierName || "Not assigned",
            trackingNumber: trackingNumber || "",
            status: "Assigned",
          },
        });
      }
    }

    const note = input.note?.trim();
    if (note) {
      await prisma.orderNote.create({
        data: {
          orderId: input.orderId,
          note,
          isPrivate: !input.noteVisibleToReseller,
          authorRole: "ADMIN",
          createdBy: admin.id,
        },
      });
    }

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "ORDER_DETAILS_UPDATED",
      targetType: "Order",
      targetId: input.orderId,
      remarks: "Updated courier/tracking/notes",
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update order.";
    return { success: false, error: message };
  }
}

/**
 * Admin verifies or rejects a reseller's submitted security deposit proof.
 * Only valid while the proof is in `SUBMITTED` state — this is the
 * duplicate-action guard (an already-verified/rejected proof can't be
 * re-actioned here). Does not touch wallet balances; it only unblocks (or
 * keeps blocking) the order's own status transitions via the guard in
 * `OrderService.updateOrderStatus`.
 *
 * The status check + write is a single conditional `updateMany` (WHERE id
 * AND depositProofStatus = 'SUBMITTED') rather than a separate read then
 * write, so two concurrent verify/reject calls on the same proof can't both
 * succeed — Postgres serializes the two UPDATEs on the row, and whichever
 * runs second finds the WHERE clause no longer matches and affects 0 rows.
 */
export async function verifyOrderDepositProofAction(input: {
  orderId: string;
  approve: boolean;
  remarks?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    // Rejecting a reseller's payment proof must always carry a reason —
    // it's what the rejection email/template and the reseller-side display
    // build on, so an unexplained rejection is never accepted.
    if (!input.approve && !input.remarks?.trim()) {
      return { success: false, error: "A remark/reason is required to reject a deposit proof." };
    }

    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id: input.orderId } });
      if (!existing) {
        throw new Error("Order not found.");
      }

      // On verification, record the held security-deposit amount on the
      // order using the reseller's resolved required floor (override →
      // SystemSetting → default). Pure data capture for the later release /
      // failed-delivery phases — no wallet or ledger write happens here.
      let verifiedSecurityDeposit: number | undefined;
      if (input.approve && existing.resellerId) {
        const reseller = await tx.reseller.findUnique({
          where: { id: existing.resellerId },
          select: { securityDepositOverride: true },
        });
        verifiedSecurityDeposit = await resolveResellerSecurityDeposit(
          reseller?.securityDepositOverride != null ? Number(reseller.securityDepositOverride) : null,
        );
      }

      const claimed = await tx.order.updateMany({
        where: { id: input.orderId, depositProofStatus: "SUBMITTED" },
        data: {
          depositProofStatus: input.approve ? "VERIFIED" : "REJECTED",
          depositProofVerifiedAt: new Date(),
          depositProofVerifiedBy: admin.id,
          depositProofRemarks: input.remarks?.trim() || null,
          ...(verifiedSecurityDeposit != null ? { securityDeposit: verifiedSecurityDeposit } : {}),
        },
      });

      if (claimed.count === 0) {
        throw new Error(
          `Deposit proof is '${existing.depositProofStatus}', not awaiting verification.`,
        );
      }

      // Same timeline pattern every order state change uses — the reseller
      // sees this row in their order thread, so the rejection reason is
      // visible to them without a separate notification surface.
      await tx.orderTimeline.create({
        data: {
          orderId: input.orderId,
          status: existing.status,
          financialStatus: existing.financialStatus,
          title: input.approve
            ? "Security deposit proof verified"
            : "Security deposit proof rejected",
          description: [
            input.remarks?.trim() ? `Admin remarks: ${input.remarks.trim()}` : null,
            verifiedSecurityDeposit != null
              ? `Recorded security deposit: ${formatTaka(verifiedSecurityDeposit)}`
              : null,
          ]
            .filter(Boolean)
            .join(" · "),
          createdBy: admin.id,
        },
      });

      return existing;
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: input.approve ? "DEPOSIT_PROOF_VERIFIED" : "DEPOSIT_PROOF_REJECTED",
      targetType: "Order",
      targetId: input.orderId,
      remarks: input.remarks || undefined,
    });

    // Notify the reseller by email — best-effort, never blocks the action
    // itself (sendEmail() never throws) and skipped for phone-only accounts
    // whose email is a non-deliverable synthetic placeholder.
    if (order.resellerId) {
      const reseller = await prisma.reseller.findUnique({
        where: { id: order.resellerId },
        select: { user: { select: { name: true, email: true } } },
      });
      if (reseller?.user.email && !isPhoneEmail(reseller.user.email)) {
        const { subject, html, text } = input.approve
          ? depositApprovedTemplate({ name: reseller.user.name, orderNumber: order.orderNumber })
          : depositRejectedTemplate({ name: reseller.user.name, orderNumber: order.orderNumber, remarks: input.remarks });

        const variables = input.approve
          ? { name: reseller.user.name, orderNumber: order.orderNumber }
          : { name: reseller.user.name, orderNumber: order.orderNumber, remarks: input.remarks || "N/A" };

        // Fire-and-forget: email dispatch must never block the admin action response
        // or delay the UI toast (sendEmail logs attempt to EmailLog automatically).
        sendEmail({
          to: reseller.user.email,
          sender: "system",
          template: input.approve ? "deposit-approved" : "deposit-rejected",
          subject,
          html,
          text,
          variables,
          relatedType: "Order",
          relatedId: input.orderId,
        }).catch((emailError) => {
          console.error(
            `[orderActions] Deposit proof notification email failed for order ${order.orderNumber}:`,
            emailError,
          );
        });
      }
    }

    revalidatePath("/admin/orders");
    revalidatePath("/reseller");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to verify deposit proof.";
    return { success: false, error: message };
  }
}

/**
 * Admin action to settle a failed delivery / customer refusal by manually entering
 * the courier failed-delivery charge.
 * Net refund = max(0, securityDeposit - failedDeliveryCharge).
 */
export async function settleFailedDeliveryAction(input: {
  orderId: string;
  failedDeliveryCharge: number;
  remarks?: string;
}): Promise<{ success: boolean; error?: string; refundAmount?: number; dueIncurred?: number }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (input.failedDeliveryCharge < 0) {
      return { success: false, error: "Failed delivery charge cannot be negative." };
    }

    const result = await OrderService.settleFailedDelivery({
      orderId: input.orderId,
      failedDeliveryCharge: input.failedDeliveryCharge,
      settledBy: admin.id,
      remarks: input.remarks,
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "FAILED_DELIVERY_SETTLED",
      targetType: "Order",
      targetId: input.orderId,
      remarks: `Failed delivery charge ৳${input.failedDeliveryCharge}, Refund ৳${result.refundAmount}${result.dueIncurred > 0 ? `, Due Incurred ৳${result.dueIncurred}` : ""}`,
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    revalidatePath("/reseller");

    return {
      success: true,
      refundAmount: result.refundAmount,
      dueIncurred: result.dueIncurred,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to settle failed delivery.";
    return { success: false, error: message };
  }
}

/**
 * Operationally corrects an order's physical status (e.g. reversing an accidental
 * status misclick) while strictly enforcing financial safety guards.
 *
 * Hard-blocks correction if the order has a finalized financial settlement
 * (`financialStatus === "SETTLED" || "OUTSTANDING_DUE"`) or an existing `SettlementRecord`.
 *
 * BTR-026: a correction that moves the order INTO CANCELLED or RETURNED
 * restores its inventory in the same transaction as the status write (see
 * OrderService.restoreInventoryForOrder), guarded against double-restoring
 * stock that an earlier CANCELLED/RETURNED transition already returned.
 */
export async function correctOrderStatusAction(input: {
  orderId: string;
  targetStatus: OrderStatus;
  reason: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (!input.reason || input.reason.trim().length < 5) {
      return {
        success: false,
        error: "A valid correction reason (minimum 5 characters) is required.",
      };
    }

    const order = await prisma.order.findUnique({
      where: { id: input.orderId },
      include: { settlementRecord: true },
    });

    if (!order) {
      return { success: false, error: "Order not found." };
    }

    if (
      order.financialStatus === "SETTLED" ||
      order.financialStatus === "OUTSTANDING_DUE" ||
      order.settlementRecord !== null
    ) {
      return {
        success: false,
        error:
          "Cannot operationally correct status on an order with finalized financial settlement. Financial reversal required.",
      };
    }

    // BTR-027: manual correction must not bypass the deposit-proof gate the
    // normal workflow enforces (OrderService.updateOrderStatus blocks
    // PROCESSING for unverified deposits) — a reseller order whose deposit
    // proof is pending can't be pushed to PROCESSING/SHIPPED via correction
    // either.
    if (
      order.resellerId &&
      (input.targetStatus === "PROCESSING" || input.targetStatus === "SHIPPED") &&
      (order.depositProofStatus === "PENDING_SUBMISSION" || order.depositProofStatus === "SUBMITTED")
    ) {
      return {
        success: false,
        error: "Deposit verification required before processing reseller order.",
      };
    }

    // BTR-026.1: a correction moving the order INTO CANCELLED or RETURNED
    // restores stock exactly like the normal transition flow in
    // OrderService.updateOrderStatus does. Conversely, a correction REOPENING
    // an order FROM CANCELLED/RETURNED back to an active status re-deducts
    // stock (via OrderService.deductInventoryForOrder) so subsequent returns/
    // cancellations do not double-restore stock.
    const entersRestockableStatus = input.targetStatus === "CANCELLED" || input.targetStatus === "RETURNED";
    const currentlyRestocked = order.status === "CANCELLED" || order.status === "RETURNED";
    const isReopeningFromRestocked = currentlyRestocked && !entersRestockableStatus;

    await prisma.$transaction(async (tx) => {
      // Conditional on the status read above (not just the id) so a status
      // change racing this one — another correction, or a normal
      // updateOrderStatusAction call — loses cleanly instead of both
      // transactions restocking the same order. Same guarded-write pattern
      // verifyOrderDepositProofAction uses above.
      const claimed = await tx.order.updateMany({
        where: { id: input.orderId, status: order.status },
        data: {
          status: input.targetStatus,
          updatedBy: admin.id,
        },
      });

      if (claimed.count === 0) {
        throw new Error("Order status changed concurrently — please refresh and try again.");
      }

      if (isReopeningFromRestocked) {
        await OrderService.deductInventoryForOrder(tx, input.orderId);
      } else if (entersRestockableStatus && !currentlyRestocked) {
        await OrderService.restoreInventoryForOrder(tx, input.orderId);
      }

      await tx.orderTimeline.create({
        data: {
          orderId: input.orderId,
          status: input.targetStatus,
          financialStatus: order.financialStatus,
          title: "Order status corrected",
          description: `Status manually corrected from ${order.status} to ${input.targetStatus}. Reason: ${input.reason.trim()}`,
          createdBy: admin.id,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "ORDER_STATUS_CORRECTED",
          entityType: "Order",
          entityId: input.orderId,
          details: {
            fromStatus: order.status,
            toStatus: input.targetStatus,
            reason: input.reason.trim(),
          },
        },
      });
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    revalidatePath("/reseller");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to correct order status.";
    return { success: false, error: message };
  }
}


