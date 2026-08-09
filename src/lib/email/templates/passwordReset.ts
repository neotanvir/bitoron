import { emailLayout, emailButton, escapeHtml } from "./layout";

export interface PasswordResetTemplateParams {
  name: string;
  url: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function passwordResetTemplate({ name, url }: PasswordResetTemplateParams): RenderedEmail {
  const subject = "Reset your Bitoron.bd password";
  const safeName = escapeHtml(name || "there");

  const html = emailLayout({
    previewText: "Reset your Bitoron.bd password",
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">Reset your password</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">We received a request to reset the password on your Bitoron.bd account. Click the button below to choose a new one.</p>
      <p style="margin:0 0 24px;">${emailButton("Reset Password", url)}</p>
      <p style="margin:0 0 8px;color:#6b7280;font-size:13px;">This link will expire soon and can only be used once. If you didn't request this, you can safely ignore this email — your password will not change.</p>
    `,
  });

  const text = [
    `Hi ${name || "there"},`,
    "",
    "We received a request to reset the password on your Bitoron.bd account.",
    "Open this link to choose a new one:",
    url,
    "",
    "This link will expire soon and can only be used once. If you didn't request this, you can safely ignore this email.",
  ].join("\n");

  return { subject, html, text };
}
