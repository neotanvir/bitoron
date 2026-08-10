import { emailLayout, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface DepositRejectedTemplateParams {
  name: string;
  orderNumber: string;
  remarks?: string | null;
}

export function depositRejectedTemplate({ name, orderNumber, remarks }: DepositRejectedTemplateParams): RenderedEmail {
  const subject = `Security deposit proof rejected for order #${orderNumber}`;
  const safeName = escapeHtml(name || "there");
  const safeOrderNumber = escapeHtml(orderNumber);
  const safeRemarks = remarks?.trim() ? escapeHtml(remarks.trim()) : null;

  const html = emailLayout({
    previewText: `Your security deposit proof for order #${orderNumber} was rejected`,
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">Deposit proof rejected</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">Your security deposit proof for order <strong>#${safeOrderNumber}</strong> could not be verified and was rejected.</p>
      ${safeRemarks ? `<p style="margin:0 0 16px;color:#6b7280;font-size:13px;"><strong>Reason:</strong> ${safeRemarks}</p>` : ""}
      <p style="margin:0;color:#6b7280;font-size:13px;">Please submit a new proof of payment from your reseller dashboard so this order can continue processing.</p>
    `,
  });

  const text = [
    `Hi ${name || "there"},`,
    "",
    `Your security deposit proof for order #${orderNumber} could not be verified and was rejected.`,
    ...(safeRemarks ? ["", `Reason: ${remarks!.trim()}`] : []),
    "",
    "Please submit a new proof of payment from your reseller dashboard so this order can continue processing.",
  ].join("\n");

  return { subject, html, text };
}
