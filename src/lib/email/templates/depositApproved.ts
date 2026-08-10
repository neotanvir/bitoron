import { emailLayout, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface DepositApprovedTemplateParams {
  name: string;
  orderNumber: string;
}

export function depositApprovedTemplate({ name, orderNumber }: DepositApprovedTemplateParams): RenderedEmail {
  const subject = `Security deposit verified for order #${orderNumber}`;
  const safeName = escapeHtml(name || "there");
  const safeOrderNumber = escapeHtml(orderNumber);

  const html = emailLayout({
    previewText: `Your security deposit proof for order #${orderNumber} was verified`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">Deposit verified</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">Your security deposit proof for order <strong>#${safeOrderNumber}</strong> has been reviewed and verified. This order can now continue processing.</p>
      <p style="margin:0;color:#6b7280;font-size:13px;">You can check the order's status any time from your reseller dashboard.</p>
    `,
  });

  const text = [
    `Hi ${name || "there"},`,
    "",
    `Your security deposit proof for order #${orderNumber} has been reviewed and verified. This order can now continue processing.`,
    "",
    "You can check the order's status any time from your reseller dashboard.",
  ].join("\n");

  return { subject, html, text };
}
