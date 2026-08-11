import { emailLayout, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface InternalOrderNotificationTemplateParams {
  orderNumber: string;
  /** Short headline for the event, e.g. "Order received", "Order cancelled". */
  statusTitle: string;
  customerName: string;
  customerPhone: string;
  /** Pre-formatted (e.g. via `formatTaka`) — this template stays presentation-only. */
  grandTotal: string;
  /** e.g. "2x Product A, 1x Product B". */
  itemsSummary: string;
  resellerName?: string | null;
}

/**
 * Internal/business-facing order notification (Phase 4A) — distinct from
 * `orderStatusUpdateTemplate`, which is written for the customer. Sent to
 * the admin-configured receiver list (`order_notification_receiver_emails`)
 * independently of whether the order itself has a customer email on file.
 */
export function internalOrderNotificationTemplate({
  orderNumber,
  statusTitle,
  customerName,
  customerPhone,
  grandTotal,
  itemsSummary,
  resellerName,
}: InternalOrderNotificationTemplateParams): RenderedEmail {
  const subject = `${statusTitle} — Order #${orderNumber}`;
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeStatusTitle = escapeHtml(statusTitle);
  const safeCustomerName = escapeHtml(customerName || "Guest");
  const safeCustomerPhone = escapeHtml(customerPhone || "—");
  const safeGrandTotal = escapeHtml(grandTotal);
  const safeItemsSummary = escapeHtml(itemsSummary);
  const safeResellerName = resellerName ? escapeHtml(resellerName) : null;

  const html = emailLayout({
    previewText: `${statusTitle} — Order #${orderNumber} (${grandTotal})`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">${safeStatusTitle}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:13px;">
        <tr><td style="padding:2px 0;color:#6b7280;">Order</td><td style="padding:2px 0;text-align:right;font-weight:700;">#${safeOrderNumber}</td></tr>
        <tr><td style="padding:2px 0;color:#6b7280;">Customer</td><td style="padding:2px 0;text-align:right;">${safeCustomerName}</td></tr>
        <tr><td style="padding:2px 0;color:#6b7280;">Phone</td><td style="padding:2px 0;text-align:right;">${safeCustomerPhone}</td></tr>
        ${safeResellerName ? `<tr><td style="padding:2px 0;color:#6b7280;">Reseller</td><td style="padding:2px 0;text-align:right;">${safeResellerName}</td></tr>` : ""}
        <tr><td style="padding:2px 0;color:#6b7280;">Items</td><td style="padding:2px 0;text-align:right;">${safeItemsSummary}</td></tr>
        <tr><td style="padding:6px 0 0;color:#6b7280;font-weight:700;">Total</td><td style="padding:6px 0 0;text-align:right;font-weight:700;">${safeGrandTotal}</td></tr>
      </table>
      <p style="margin:0;color:#6b7280;font-size:13px;">Open the admin panel to view full order details.</p>
    `,
  });

  const text = [
    `${statusTitle} — Order #${orderNumber}`,
    "",
    `Customer: ${customerName || "Guest"}`,
    `Phone: ${customerPhone || "—"}`,
    ...(resellerName ? [`Reseller: ${resellerName}`] : []),
    `Items: ${itemsSummary}`,
    `Total: ${grandTotal}`,
  ].join("\n");

  return { subject, html, text };
}
