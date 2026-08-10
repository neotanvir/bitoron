import { emailLayout, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface OrderStatusUpdateTemplateParams {
  name: string;
  orderNumber: string;
  /** Short customer-facing headline for this status, e.g. "Order shipped". */
  statusTitle: string;
  /** One-sentence customer-facing description of what happened. */
  statusBody: string;
}

/**
 * One generic order-lifecycle email, parameterized per status (Phase 3B) —
 * deliberately a single template rather than one per status, keeping the
 * notification foundation's email footprint small; splitting into
 * per-status templates is a natural follow-up once this is proven out.
 */
export function orderStatusUpdateTemplate({
  name,
  orderNumber,
  statusTitle,
  statusBody,
}: OrderStatusUpdateTemplateParams): RenderedEmail {
  const subject = `${statusTitle} — Order #${orderNumber}`;
  const safeName = escapeHtml(name || "there");
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeStatusTitle = escapeHtml(statusTitle);
  const safeStatusBody = escapeHtml(statusBody);

  const html = emailLayout({
    previewText: `${statusTitle} — Order #${orderNumber}`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">${safeStatusTitle}</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">${safeStatusBody}</p>
      <p style="margin:0;color:#6b7280;font-size:13px;">Order #${safeOrderNumber}</p>
    `,
  });

  const text = [`Hi ${name || "there"},`, "", statusBody, "", `Order #${orderNumber}`].join("\n");

  return { subject, html, text };
}
