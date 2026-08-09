import { emailLayout, emailButton, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface VerifyEmailTemplateParams {
  name: string;
  url: string;
}

export function verifyEmailTemplate({ name, url }: VerifyEmailTemplateParams): RenderedEmail {
  const subject = "Verify your Bitoron.bd email address";
  const safeName = escapeHtml(name || "there");

  const html = emailLayout({
    previewText: "Verify your Bitoron.bd email address",
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">Verify your email</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">Confirm this is your email address to finish securing your Bitoron.bd account.</p>
      <p style="margin:0 0 24px;">${emailButton("Verify Email", url)}</p>
      <p style="margin:0 0 8px;color:#6b7280;font-size:13px;">If you didn't create a Bitoron.bd account, you can safely ignore this email.</p>
    `,
  });

  const text = [
    `Hi ${name || "there"},`,
    "",
    "Confirm this is your email address to finish securing your Bitoron.bd account.",
    "Open this link to verify:",
    url,
    "",
    "If you didn't create a Bitoron.bd account, you can safely ignore this email.",
  ].join("\n");

  return { subject, html, text };
}
