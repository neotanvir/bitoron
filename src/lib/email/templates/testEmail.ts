import { emailLayout, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface TestEmailTemplateParams {
  triggeredByName: string;
}

/** Admin-triggered SMTP connectivity check — /admin/settings only. */
export function testEmailTemplate({ triggeredByName }: TestEmailTemplateParams): RenderedEmail {
  const subject = "Bitoron.bd SMTP test email";
  const safeName = escapeHtml(triggeredByName || "an admin");
  const sentAt = new Date().toISOString();

  const html = emailLayout({
    previewText: "This is a test email from Bitoron.bd admin settings.",
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">SMTP test email</p>
      <p style="margin:0 0 16px;">This is a test email triggered by ${safeName} from the Bitoron.bd admin settings page, sent at ${escapeHtml(sentAt)}.</p>
      <p style="margin:0 0 8px;color:#6b7280;font-size:13px;">If you received this, outbound SMTP is configured correctly.</p>
    `,
  });

  const text = [
    "SMTP test email",
    "",
    `This is a test email triggered by ${triggeredByName || "an admin"} from the Bitoron.bd admin settings page, sent at ${sentAt}.`,
    "If you received this, outbound SMTP is configured correctly.",
  ].join("\n");

  return { subject, html, text };
}
