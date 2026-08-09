import "server-only";
import nodemailer from "nodemailer";

/**
 * Hostinger provides two separate mailboxes, each with its own SMTP
 * credentials: `noreply@bitoron.bd` for system/transactional mail and
 * `info@bitoron.bd` for anything a recipient might reasonably reply to.
 * Credentials are read from environment variables only — never hardcoded —
 * and the address itself falls back to the documented mailbox name if unset
 * (that's a routing default, not a secret, so a fallback is safe).
 */
export type EmailSender = "system" | "support";

interface SenderConfig {
  address: string;
  user: string;
  pass: string;
}

function senderConfig(sender: EmailSender): SenderConfig {
  if (sender === "support") {
    return {
      address: process.env.SMTP_SUPPORT_USER || "info@bitoron.bd",
      user: process.env.SMTP_SUPPORT_USER || "",
      pass: process.env.SMTP_SUPPORT_PASS || "",
    };
  }

  return {
    address: process.env.SMTP_SYSTEM_USER || "noreply@bitoron.bd",
    user: process.env.SMTP_SYSTEM_USER || "",
    pass: process.env.SMTP_SYSTEM_PASS || "",
  };
}

/** The address mail from this sender identity should appear to come from. */
export function senderAddress(sender: EmailSender): string {
  return senderConfig(sender).address;
}

// One transporter per sender identity, created lazily and reused — avoids
// reconnecting on every send while still keeping the two mailboxes' auth
// fully independent.
const transporters = new Map<EmailSender, nodemailer.Transporter>();

export function getSmtpTransport(sender: EmailSender): nodemailer.Transporter {
  const cached = transporters.get(sender);
  if (cached) return cached;

  const { user, pass } = senderConfig(sender);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 465,
    secure: (process.env.SMTP_SECURE ?? "true") === "true",
    auth: { user, pass },
  });

  transporters.set(sender, transport);
  return transport;
}
