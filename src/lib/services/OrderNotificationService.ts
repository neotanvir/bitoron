import "server-only";
import { prisma } from "@/lib/prisma";
import { NotificationService } from "./NotificationService";
import { sendEmail } from "@/lib/email/service";
import { sendSms } from "@/lib/sms/service";
import { orderStatusUpdateTemplate } from "@/lib/email/templates/orderStatusUpdate";
import { internalOrderNotificationTemplate } from "@/lib/email/templates/internalOrderNotification";
import { getOrderNotificationReceiverEmails } from "@/lib/notifications/orderReceiverSettings";
import { isPhoneEmail } from "@/lib/auth/validation";
import { formatTaka } from "@/lib/format";
import type { NotificationType } from "@prisma/client";

/**
 * The shared system account every guest checkout resolves to
 * (`checkoutActions.ts`) — a real `@bitoron.bd` address, so it does NOT
 * match `isPhoneEmail()`'s sentinel check and must be excluded explicitly.
 * No channel (in-app, email, or SMS) should ever be dispatched to this
 * shared account — it isn't a real, reachable person.
 */
const GUEST_EMAIL = "guest@bitoron.bd";

interface StatusCopy {
  title: string;
  body: (orderNumber: string) => string;
  notificationType: NotificationType;
  /** Fan out an in-app notification to every ADMIN/SUPER_ADMIN/MANAGER too — reserved for events that need operational attention, not every transition. */
  notifyAdmins?: boolean;
}

/**
 * Customer-facing copy per `OrderStatus`. A status with no entry here is
 * deliberately silent (still recorded in `OrderTimeline`, just no
 * customer/reseller notification) rather than falling back to a generic
 * message — every status this system can reach is listed explicitly so a
 * missing one is a visible gap in this table, not silently ignored.
 */
const STATUS_COPY: Record<string, StatusCopy> = {
  PENDING: {
    title: "Order received",
    body: (n) => `We've received your order #${n}.`,
    notificationType: "ORDER_APPROVED",
    notifyAdmins: true,
  },
  HOLD_APPLIED: {
    title: "Order approved",
    body: (n) => `Your order #${n} has been approved and is on hold pending processing.`,
    notificationType: "ORDER_UPDATE",
  },
  PROCESSING: {
    title: "Order processing",
    body: (n) => `Your order #${n} is now being processed.`,
    notificationType: "ORDER_UPDATE",
  },
  SHIPPED: {
    title: "Order shipped",
    body: (n) => `Your order #${n} has shipped.`,
    notificationType: "ORDER_SHIPPED",
  },
  DELIVERED: {
    title: "Order delivered",
    body: (n) => `Your order #${n} has been delivered.`,
    notificationType: "ORDER_DELIVERED",
  },
  CANCELLED: {
    title: "Order cancelled",
    body: (n) => `Your order #${n} has been cancelled.`,
    notificationType: "ORDER_UPDATE",
    notifyAdmins: true,
  },
  RETURNED: {
    title: "Order returned",
    body: (n) => `Your order #${n} was marked returned.`,
    notificationType: "ORDER_UPDATE",
  },
  REFUNDED: {
    title: "Order refunded",
    body: (n) => `Your order #${n} has been refunded.`,
    notificationType: "ORDER_UPDATE",
  },
  CLOSED: {
    title: "Order closed",
    body: (n) => `Your order #${n} has been closed.`,
    notificationType: "ORDER_UPDATE",
  },
};

/**
 * Idempotency check keyed on `OrderTimeline` event identity (Phase 3B
 * decision): every notification this service writes tags its `data` with
 * `{ timelineEntryId }`, so re-dispatching for the same timeline row is a
 * no-op per recipient — the same existence-check shape already proven
 * correct on the wallet-ledger side
 * (`walletRepository.findLedgerEntryByOrderAndType`), applied here instead
 * of a new unique constraint (`Notification.data` is already `Json?` — no
 * schema change).
 */
async function alreadyDispatched(userId: string, timelineEntryId: string): Promise<boolean> {
  const existing = await prisma.notification.findFirst({
    where: {
      userId,
      data: { path: ["timelineEntryId"], equals: timelineEntryId },
    },
    select: { id: true },
  });
  return Boolean(existing);
}

/**
 * Sends the customer-facing status-update email, if `email` is a real,
 * usable address (not empty, not a phone-derived sentinel, not the shared
 * guest account). Shared by both the normal (logged-in) buyer path and the
 * guest-with-contact-email path below, since both send the exact same
 * template.
 */
async function sendOrderStatusEmail(params: {
  email: string | null;
  name: string;
  orderId: string;
  orderNumber: string;
  copy: StatusCopy;
}): Promise<void> {
  const { email, name, orderId, orderNumber, copy } = params;
  if (!email || isPhoneEmail(email) || email === GUEST_EMAIL) return;

  const { subject, html, text } = orderStatusUpdateTemplate({
    name,
    orderNumber,
    statusTitle: copy.title,
    statusBody: copy.body(orderNumber),
  });
  await sendEmail({
    to: email,
    sender: "system",
    template: "order-status-update",
    subject,
    html,
    text,
    variables: {
      name,
      orderNumber,
      statusTitle: copy.title,
      statusBody: copy.body(orderNumber),
    },
    relatedType: "Order",
    relatedId: orderId,
  });
}

async function dispatchToRecipient(params: {
  userId: string;
  name: string;
  email: string | null;
  phone: string;
  orderId: string;
  orderNumber: string;
  timelineEntryId: string;
  copy: StatusCopy;
  /** "all" = in-app + email + SMS (the buyer); "in_app_only" = the attributed reseller, who already has their own dashboard/wallet visibility. */
  channels: "all" | "in_app_only";
}): Promise<void> {
  const { userId, name, email, phone, orderId, orderNumber, timelineEntryId, copy, channels } = params;

  if (await alreadyDispatched(userId, timelineEntryId)) return;

  await NotificationService.sendNotification({
    userId,
    type: copy.notificationType,
    title: copy.title,
    body: copy.body(orderNumber),
    data: { orderId, orderNumber, timelineEntryId },
  });

  if (channels !== "all") return;

  // Email — optional only. Resolved from the order's own customer record,
  // never assumed present.
  await sendOrderStatusEmail({ email, name, orderId, orderNumber, copy });

  // SMS — phone is mandatory on every account (including guest checkouts,
  // via the shipping address), so this fires for every buyer once a
  // provider exists; today it always resolves to "not configured" and
  // never throws (see src/lib/sms/service.ts).
  if (phone) {
    await sendSms({
      to: phone,
      template: "order-status-update",
      body: `${copy.title}: ${copy.body(orderNumber)}`,
      relatedType: "Order",
      relatedId: orderId,
    });
  }
}

async function notifyAdminTier(params: {
  orderId: string;
  orderNumber: string;
  timelineEntryId: string;
  copy: StatusCopy;
}): Promise<void> {
  const admins = await prisma.userRole.findMany({
    where: { role: { name: { in: ["ADMIN", "SUPER_ADMIN", "MANAGER"] } } },
    select: { userId: true },
    distinct: ["userId"],
  });

  for (const admin of admins) {
    if (await alreadyDispatched(admin.userId, params.timelineEntryId)) continue;
    await NotificationService.sendNotification({
      userId: admin.userId,
      type: "ORDER_UPDATE",
      title: `${params.copy.title} — Order #${params.orderNumber}`,
      body: params.copy.body(params.orderNumber),
      data: { orderId: params.orderId, orderNumber: params.orderNumber, timelineEntryId: params.timelineEntryId },
    });
  }
}

/**
 * Mandatory internal order-notification email (Phase 4A) — sent to the
 * admin-configured receiver list (`order_notification_receiver_emails`),
 * entirely independent of `notifyAdminTier`'s in-app fan-out above (which
 * only reaches users holding an ADMIN/SUPER_ADMIN/MANAGER role) and of any
 * customer email on the order. An empty receiver list is a no-op, not an
 * error — nothing to send to until an admin configures one.
 */
async function notifyOrderReceiverEmails(params: {
  orderId: string;
  orderNumber: string;
  copy: StatusCopy;
  customerName: string;
  customerPhone: string;
  grandTotal: number;
  itemsSummary: string;
  resellerName: string | null;
}): Promise<void> {
  const receivers = await getOrderNotificationReceiverEmails();
  if (receivers.length === 0) return;

  const { subject, html, text } = internalOrderNotificationTemplate({
    orderNumber: params.orderNumber,
    statusTitle: params.copy.title,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    grandTotal: formatTaka(params.grandTotal),
    itemsSummary: params.itemsSummary,
    resellerName: params.resellerName,
  });

  const variables = {
    orderNumber: params.orderNumber,
    statusTitle: params.copy.title,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    grandTotal: formatTaka(params.grandTotal),
    itemsSummary: params.itemsSummary,
    resellerName: params.resellerName ?? "Direct / N/A",
  };

  // Sent in parallel, not sequentially — one receiver's SMTP failure (a bad
  // address, a slow/unreachable mailbox) must not delay or block delivery to
  // the others. `allSettled` (not `all`) so a rejection never turns into an
  // unhandled rejection or aborts the batch.
  const results = await Promise.allSettled(
    receivers.map((to) =>
      sendEmail({
        to,
        sender: "system",
        template: "internal-order-notification",
        subject,
        html,
        text,
        variables,
        relatedType: "Order",
        relatedId: params.orderId,
      }),
    ),
  );
  for (const [index, result] of results.entries()) {
    if (result.status === "rejected") {
      console.error(
        `[OrderNotificationService] Failed to send internal order notification to ${receivers[index]}:`,
        result.reason,
      );
    }
  }
}

/**
 * The single dispatch point for order-lifecycle notifications (Phase 3B):
 * called once, after a real `OrderTimeline` row has been committed —
 * `OrderTimeline` is the source of truth this reads from, not a second,
 * independently-triggered signal. Replaces the previously scattered direct
 * `NotificationService.sendNotification()` calls in `OrderService` and the
 * duplicate `eventBus.publish()` path in `admin/orderActions.ts`, which
 * together caused the DELIVERED double-notification bug identified in the
 * Phase 3A audit — that bug is structurally impossible now, since there is
 * exactly one call site per timeline entry, plus the idempotency check
 * above as a second layer of protection against any future duplicate call.
 *
 * Never throws — any failure is caught and logged, exactly like every
 * other notification call site in this codebase, so it can never affect
 * order/payment/wallet logic regardless of where it's called from.
 */
export async function dispatchOrderTimelineNotification(params: {
  orderId: string;
  timelineEntryId: string;
}): Promise<void> {
  try {
    const [order, entry] = await Promise.all([
      prisma.order.findUnique({
        where: { id: params.orderId },
        select: {
          id: true,
          orderNumber: true,
          userId: true,
          resellerId: true,
          contactEmail: true,
          grandTotal: true,
          user: { select: { id: true, name: true, email: true, phone: true } },
          reseller: { select: { userId: true, storeName: true, user: { select: { id: true, name: true, email: true, phone: true } } } },
          shippingAddress: { select: { fullName: true, phone: true } },
          items: { select: { productName: true, quantity: true } },
        },
      }),
      prisma.orderTimeline.findUnique({ where: { id: params.timelineEntryId }, select: { status: true } }),
    ]);

    if (!order || !entry) return;

    const copy = STATUS_COPY[entry.status];
    if (!copy) return;

    // Buyer — always the primary recipient. For a reseller-panel order,
    // `Order.userId` *is* the reseller's own account (see the Phase 3A/3B
    // audits), so this one call already covers that case correctly without
    // any special-casing. `contactEmail` (the per-order email captured at
    // checkout, Phase 4A) takes precedence over the account's own email when
    // both exist — it's the more current, order-specific value.
    if (order.user.email !== GUEST_EMAIL) {
      await dispatchToRecipient({
        userId: order.user.id,
        name: order.user.name,
        email: order.contactEmail || order.user.email,
        phone: order.user.phone,
        orderId: order.id,
        orderNumber: order.orderNumber,
        timelineEntryId: params.timelineEntryId,
        copy,
        channels: "all",
      });
    } else if (order.contactEmail) {
      // Guest checkout with a real per-order contact email on file. The
      // shared guest account isn't a real, reachable person, so no in-app
      // Notification is written for it (that account has no login), but a
      // real email was captured and belongs to a real customer — send it
      // the same status email a logged-in customer would get.
      await sendOrderStatusEmail({
        email: order.contactEmail,
        name: order.shippingAddress?.fullName || "Customer",
        orderId: order.id,
        orderNumber: order.orderNumber,
        copy,
      });
    }

    // Reseller — notified separately only when the order is attributed to
    // them but they are NOT themselves the buyer (a storefront order
    // referred via their code, as opposed to a reseller-panel order where
    // they already received the notification above as the buyer). Never
    // assume reseller and customer are the same person.
    if (order.reseller && order.reseller.userId !== order.userId) {
      await dispatchToRecipient({
        userId: order.reseller.userId,
        name: order.reseller.user.name,
        email: order.reseller.user.email,
        phone: order.reseller.user.phone,
        orderId: order.id,
        orderNumber: order.orderNumber,
        timelineEntryId: params.timelineEntryId,
        copy,
        channels: "in_app_only",
      });
    }

    if (copy.notifyAdmins) {
      await notifyAdminTier({
        orderId: order.id,
        orderNumber: order.orderNumber,
        timelineEntryId: params.timelineEntryId,
        copy,
      });

      // Mandatory internal order-notification email (Phase 4A) — independent
      // of the in-app fan-out above and of any customer email on the order.
      await notifyOrderReceiverEmails({
        orderId: order.id,
        orderNumber: order.orderNumber,
        copy,
        customerName: order.shippingAddress?.fullName || order.user.name,
        customerPhone: order.shippingAddress?.phone || order.user.phone,
        grandTotal: Number(order.grandTotal),
        itemsSummary: order.items.map((item) => `${item.quantity}x ${item.productName}`).join(", "),
        resellerName: order.reseller?.storeName ?? order.reseller?.user.name ?? null,
      });
    }
  } catch (error) {
    console.error("[OrderNotificationService] dispatch failed:", error);
  }
}
