import "server-only";

export interface SendSmsInput {
  to: string;
  /** Identifies which notification this is for — mirrors `sendEmail()`'s `template` field. */
  template: string;
  body: string;
  relatedType?: string;
  relatedId?: string;
}

export interface SendSmsResult {
  success: boolean;
  error?: string;
}

/**
 * SMS-ready abstraction (Phase 3B). No provider is wired up — Bitoron's
 * business model is phone-mandatory (`User.phone` is required, unique),
 * so every customer already has a deliverable `to` the moment a provider
 * is chosen. Until then this always returns a clear "not configured"
 * result and never throws, matching `sendEmail()`'s never-throws contract
 * (`src/lib/email/service.ts`) — callers (the notification dispatcher)
 * can treat "no provider" identically to "send failed" without any
 * special-casing.
 *
 * Deliberately no `SmsLog` table/write here — logging every attempt the
 * way `EmailLog` does is the natural companion once a real provider
 * exists, but adding that table now would be a migration with nothing to
 * log yet. Wiring a provider in later means filling in this function's
 * body (and, at that point, adding the log table) — no call site changes.
 */
export async function sendSms(input: SendSmsInput): Promise<SendSmsResult> {
  if (!process.env.SMS_PROVIDER) {
    return { success: false, error: `SMS provider not configured (recipient: ${input.to}).` };
  }

  // Provider integration goes here once one is chosen.
  return { success: false, error: "SMS provider not configured." };
}
