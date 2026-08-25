import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@/lib/prisma";
import {
  createPhoneEmail,
  isPhoneEmail,
  normalizePhone,
  phoneError,
  requiredError,
} from "./validation";
import { sendEmail } from "@/lib/email/service";
import { passwordResetTemplate } from "@/lib/email/templates/passwordReset";
import { verifyEmailTemplate } from "@/lib/email/templates/verifyEmail";
import { changeEmailConfirmationTemplate } from "@/lib/email/templates/changeEmailConfirmation";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "https://bitoron.bd",
  secret: process.env.BETTER_AUTH_SECRET,
  // Static allowlist rather than deriving trust from proxy-supplied headers
  // (e.g. x-forwarded-host) — Hostinger's proxy shouldn't dictate what's
  // trusted. Covers both domain variants so a BETTER_AUTH_URL/env mismatch
  // can't reproduce the "Invalid origin" failure again.
  trustedOrigins: [
    "https://bitoron.bd",
    "https://www.bitoron.bd",
    ...(process.env.NEXT_PUBLIC_APP_URL ? [process.env.NEXT_PUBLIC_APP_URL] : []),
  ],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  // M5: Better Auth's limiter defaults to enabled-only-in-production with
  // in-memory counters — silent in dev/staging and wiped on every redeploy.
  // Make it explicit, always on, and durable (RateLimit table; migration
  // 20260825120000_add_rate_limit_model must be deployed before this config
  // reaches production). The library's per-endpoint rules stay in force:
  // sign-in/sign-up/change-password/change-email 3 req/10s per IP+path,
  // request-password-reset & send-verification-email 3 req/60s, others
  // 100 req/10s.
  rateLimit: {
    enabled: true,
    storage: "database",
  },
  // Without trustedProxies the limiter only trusts a single-value
  // x-forwarded-for header; a multi-hop chain resolves to null and every
  // client collapses into ONE shared per-path bucket (mass 429s). Trusting
  // loopback + private ranges makes the walk-from-right algorithm pick the
  // last IP our own proxy layer appended. Verified against better-auth
  // 1.6.25's getIPFromHeader with these exact values:
  //   "client"                          -> client       (proxy overwrites XFF)
  //   "forged, client"                  -> client       (forgery ignored)
  //   "client, 10.0.0.7"                -> client       (private hop skipped)
  // KNOWN LIMITATIONS (deployment-dependent, verify after rollout):
  //   1. If Hostinger's LB appends its own PUBLIC IP ("client, lb-public"),
  //      the LB IP wins the walk and ALL visitors share one bucket -> mass
  //      429s on sign-in (3 req/10s shared). Fix: add the LB ranges here.
  //   2. If the Node port is reachable without the proxy, a forged
  //      single-value XFF fully controls the key (per-IP evasion). Fix at
  //      the platform layer (proxy must strip/overwrite client XFF).
  // Post-deploy check: SELECT DISTINCT "ipAddress" FROM "Session" ORDER BY
  // "createdAt" DESC LIMIT 20 — many real users sharing one IP means
  // limitation 1 is live.
  advanced: {
    ipAddress: {
      trustedProxies: ["127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"],
    },
  },
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    // H8: a successful password reset must invalidate every OTHER session on
    // the account — otherwise a session stolen before the reset (the "I've been
    // hacked" scenario) stays signed in after the owner reclaims the account.
    // Better Auth only revokes sessions when this is explicitly true. The
    // session performing the reset is exempt by the library itself, so the
    // normal reset → set-new-password → sign-in flow is unaffected.
    revokeSessionsOnPasswordReset: true,
    // Called by Better Auth's own /request-password-reset endpoint with a
    // pre-built, working reset URL (already pointed at our /reset-password
    // page — see `redirectTo` passed from betterAuthClient.ts). Swallow any
    // error from the callback body itself (not just the SMTP send, which
    // sendEmail() already never throws for) so a template/logging bug here
    // can never surface as a broken password-reset *request*.
    sendResetPassword: async ({ user, url }) => {
      try {
        // Phone-only customers are stored with a synthetic, non-deliverable
        // sentinel email (`{phone}@phone.bitoron.bd`, see validation.ts) —
        // never attempt to send real mail to it.
        if (isPhoneEmail(user.email)) {
          console.log(`[auth] Skipping email delivery for synthetic phone account (${user.email}).`);
          return;
        }

        // BTR-028.1: Ensure reset link points to valid production domain if
        // Better Auth generated a localhost link due to env differences.
        const appBase = (process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "https://bitoron.bd").replace(/\/$/, "");
        let resetUrl = url;
        if (resetUrl.includes("localhost:3000")) {
          resetUrl = resetUrl.replace(/http:\/\/localhost:3000/, appBase);
        }

        const { subject, html, text } = passwordResetTemplate({ name: user.name, url: resetUrl });
        await sendEmail({
          to: user.email,
          sender: "system",
          template: "password-reset",
          subject,
          html,
          text,
          variables: {
            name: user.name,
            url: resetUrl,
          },
          relatedType: "User",
          relatedId: user.id,
        });
      } catch (error) {
        console.error("[auth] sendResetPassword callback failed:", error);
      }
    },
  },
  // `sendOnSignUp` dispatches a verification email at registration.
  // `requireEmailVerification` is intentionally NOT set (defaults false) —
  // Bitoron is phone-first and many customers register with no real email
  // at all, so verification must stay informational, never a login gate.
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      try {
        if (isPhoneEmail(user.email)) return;

        const { subject, html, text } = verifyEmailTemplate({ name: user.name, url });
        await sendEmail({
          to: user.email,
          sender: "system",
          template: "verify-email",
          subject,
          html,
          text,
          variables: {
            name: user.name,
            url,
          },
          relatedType: "User",
          relatedId: user.id,
        });
      } catch (error) {
        console.error("[auth] sendVerificationEmail callback failed:", error);
      }
    },
  },
  // Bitoron is phone-first: `phone` is the required, unique identifier on the
  // `User` model (NOT NULL, @unique in schema.prisma), while `email` is
  // optional. Better Auth's email/password flow needs an email-like identifier,
  // so an email-less customer is given an internal sentinel id derived from
  // their phone (see `createPhoneEmail` in lib/auth/validation.ts). For
  // that to round-trip, Better Auth must know about `phone` and persist it.
  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: true,
        unique: true,
        input: true,
        returned: true,
      },
    },
    // Self-service email change (Profile Settings phase). Deliberately
    // verification-gated end to end — never instant:
    //  - `updateEmailWithoutVerification` is left unset/false, so an email
    //    is never overwritten before its new owner proves they control it.
    //  - `sendChangeEmailConfirmation` only fires for accounts whose
    //    *current* email is already verified — it sends a confirmation link
    //    to that OLD address first, so a hijacked session alone can't
    //    silently redirect account recovery to an attacker's inbox. Most
    //    Bitoron accounts (phone-first, unverified/sentinel email) skip this
    //    step and go straight to the next one.
    //  - The final step always goes through the existing
    //    `emailVerification.sendVerificationEmail` callback below, sending a
    //    verification link to the NEW address — the email in `User.email`
    //    only changes once that link is clicked.
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        try {
          if (isPhoneEmail(user.email)) return;

          const { subject, html, text } = changeEmailConfirmationTemplate({
            name: user.name,
            newEmail,
            url,
          });
          await sendEmail({
            to: user.email,
            sender: "system",
            template: "change-email-confirmation",
            subject,
            html,
            text,
            variables: {
              name: user.name,
              newEmail,
              url,
            },
            relatedType: "User",
            relatedId: user.id,
          });
        } catch (error) {
          console.error("[auth] sendChangeEmailConfirmation callback failed:", error);
        }
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const nameErr = requiredError(user.name || "", "Full name");
          if (nameErr) {
            throw new APIError("BAD_REQUEST", { message: nameErr });
          }

          const rawPhone = typeof user.phone === "string" ? user.phone : "";
          const normalizedPhone = normalizePhone(rawPhone);
          const phoneErr = phoneError(normalizedPhone);
          if (phoneErr) {
            throw new APIError("BAD_REQUEST", { message: phoneErr });
          }

          let email = user.email;
          if (isPhoneEmail(email)) {
            email = createPhoneEmail(normalizedPhone);
          }

          return {
            data: {
              ...user,
              name: user.name.trim(),
              phone: normalizedPhone,
              email,
            },
          };
        },
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes cache
    },
  },
});
