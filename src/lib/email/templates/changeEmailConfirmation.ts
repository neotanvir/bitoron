import { emailLayout, emailButton, escapeHtml } from "./layout";
import type { RenderedEmail } from "./passwordReset";

export interface ChangeEmailConfirmationTemplateParams {
  name: string;
  newEmail: string;
  url: string;
}

/**
 * Sent to the account's CURRENT (already-verified) email address when an
 * email change is requested — proves the requester still controls the old
 * inbox before a second, separate link is sent to the new address to finish
 * the change. Only fires for accounts whose current email is verified (see
 * `betterAuth.ts`'s `user.changeEmail.sendChangeEmailConfirmation`); most
 * accounts skip straight to the new-address verification step instead.
 */
export function changeEmailConfirmationTemplate({
  name,
  newEmail,
  url,
}: ChangeEmailConfirmationTemplateParams): RenderedEmail {
  const subject = "Confirm your Bitoron.bd email change";
  const safeName = escapeHtml(name || "there");
  const safeNewEmail = escapeHtml(newEmail);

  const html = emailLayout({
    previewText: "Confirm your Bitoron.bd email change",
    bodyHtml: `
      <p style="margin:0 0 16px;font-size:16px;font-weight:700;">Confirm email change</p>
      <p style="margin:0 0 16px;">Hi ${safeName},</p>
      <p style="margin:0 0 16px;">We received a request to change the email on your Bitoron.bd account to <strong>${safeNewEmail}</strong>. Click below to confirm — we'll then send a second link to ${safeNewEmail} to finish verifying it. Your email won't change until both steps are complete.</p>
      <p style="margin:0 0 24px;">${emailButton("Confirm Email Change", url)}</p>
      <p style="margin:0 0 8px;color:#6b7280;font-size:13px;">If you didn't request this, you can safely ignore this email — your address will not change.</p>
    `,
  });

  const text = [
    `Hi ${name || "there"},`,
    "",
    `We received a request to change the email on your Bitoron.bd account to ${newEmail}.`,
    "Open this link to confirm — we'll then send a second link to the new address to finish verifying it:",
    url,
    "",
    "If you didn't request this, you can safely ignore this email — your address will not change.",
  ].join("\n");

  return { subject, html, text };
}
