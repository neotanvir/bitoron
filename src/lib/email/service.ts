import "server-only";
import { prisma } from "@/lib/prisma";
import { getSmtpTransport, senderAddress, type EmailSender } from "./smtpClient";
import { renderEmailTemplate } from "./templateRenderer";

export interface SendEmailInput {
  to: string;
  sender: EmailSender;
  /** Identifies which template this is for `EmailLog`/debugging — e.g. "password-reset". */
  template: string;
  subject: string;
  html: string;
  text: string;
  /** Optional key-value dictionary for dynamic database template token substitution (BTR-038.2). */
  variables?: Record<string, unknown>;
  relatedType?: string;
  relatedId?: string;
  /**
   * Defaults to true. Security-critical messages (e.g. restore authorization
   * codes, backup alerts) pass false so a database EmailTemplate with the
   * same key can never replace — and silently drop — their content.
   */
  allowTemplateOverride?: boolean;
}

export interface SendEmailResult {
  success: boolean;
  error?: string;
}

/**
 * The one place anything in this app should call to send email. Never
 * throws — a failed send is caught, logged to `EmailLog`, and reported back
 * as `{ success: false }` so callers (login, password reset, order
 * placement, ...) can proceed regardless of whether the email went out.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const from = senderAddress(input.sender);

  // BTR-038.2: Resolve dynamic email content from DB template if available,
  // falling back seamlessly to caller's TypeScript template on missing/disabled.
  const rendered =
    input.allowTemplateOverride === false
      ? { subject: input.subject, html: input.html, text: input.text }
      : await renderEmailTemplate(input.template, input.variables || {}, input.subject, input.html, input.text);

  try {
    const transport = getSmtpTransport(input.sender);
    await transport.sendMail({
      from: `"Bitoron.bd" <${from}>`,
      to: input.to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    await logEmailAttempt({ ...input, subject: rendered.subject, from, status: "SENT" });
    return { success: true };
  } catch (error) {
    // Never log the SMTP password — only the transport's own error message,
    // which nodemailer does not include credentials in.
    const message = error instanceof Error ? error.message : "Failed to send email.";
    console.error(`[email] Failed to send "${input.template}" to ${input.to}:`, message);
    await logEmailAttempt({ ...input, subject: rendered.subject, from, status: "FAILED", error: message });
    return { success: false, error: message };
  }
}

async function logEmailAttempt(params: {
  to: string;
  from: string;
  template: string;
  subject: string;
  status: "SENT" | "FAILED";
  error?: string;
  relatedType?: string;
  relatedId?: string;
}): Promise<void> {
  try {
    if (!process.env.DATABASE_URL) return;

    await prisma.emailLog.create({
      data: {
        recipient: params.to,
        sender: params.from,
        template: params.template,
        subject: params.subject,
        status: params.status,
        error: params.error ?? null,
        relatedType: params.relatedType ?? null,
        relatedId: params.relatedId ?? null,
      },
    });
  } catch (logError) {
    // The audit trail failing to write must never mask the actual send
    // result or throw into the caller.
    console.error("[email] Failed to write EmailLog:", logError);
  }
}
