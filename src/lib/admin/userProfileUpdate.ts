import type { PrismaClient } from "@prisma/client";
import { normalizePhone } from "@/lib/auth/validation";

/**
 * Admin edits of a user's core profile (name / email / phone).
 *
 * Security rule: an email address is "verified" only for the address the user
 * proved they control. When an admin changes the email — for any user,
 * including a SUPER_ADMIN or themselves — verification is reset
 * (`emailVerified=false`, `emailVerifiedAt=null`). Otherwise an account could
 * be pointed at an unproven inbox while still looking verified, which would
 * let restore authorization codes (and other verified-email flows) go to it.
 *
 * Only a real change of address resets verification: re-saving the same
 * address with different letter case or surrounding whitespace, or editing
 * only the name/phone, keeps the existing status.
 */

export interface UserProfileSnapshot {
  name: string;
  email: string | null;
  phone: string;
  emailVerified: boolean;
}

export interface UserProfileInput {
  name?: string;
  email?: string | null;
  phone?: string;
}

export interface UserProfileUpdatePlan {
  data: {
    name: string;
    email: string | null;
    phone: string;
    emailVerified?: false;
    emailVerifiedAt?: null;
  };
  emailChanged: boolean;
  /** True when this edit takes away a previously verified status. */
  verificationReset: boolean;
}

function comparableEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim();
  return trimmed ? trimmed.toLowerCase() : null;
}

export function planUserProfileUpdate(existing: UserProfileSnapshot, input: UserProfileInput): UserProfileUpdatePlan {
  const email = input.email !== undefined ? input.email?.trim() || null : existing.email;
  const emailChanged = comparableEmail(email) !== comparableEmail(existing.email);
  return {
    data: {
      name: input.name !== undefined ? input.name.trim() : existing.name,
      email,
      phone: input.phone !== undefined ? normalizePhone(input.phone) : existing.phone,
      ...(emailChanged ? { emailVerified: false as const, emailVerifiedAt: null } : {}),
    },
    emailChanged,
    verificationReset: emailChanged && existing.emailVerified,
  };
}

/**
 * Applies an admin profile edit and its audit records in ONE transaction, so an
 * email change can never reset (or keep) verification without being audited.
 * Audit rows never contain the email addresses themselves.
 */
export async function applyAdminUserProfileUpdate(
  prisma: PrismaClient,
  params: { actorId: string; userId: string; existing: UserProfileSnapshot; input: UserProfileInput },
): Promise<UserProfileUpdatePlan> {
  const plan = planUserProfileUpdate(params.existing, params.input);
  const changedFields = (["name", "email", "phone"] as const).filter((f) =>
    f === "email" ? plan.emailChanged : plan.data[f] !== params.existing[f],
  );
  await prisma.$transaction([
    prisma.user.update({ where: { id: params.userId }, data: plan.data }),
    prisma.auditLog.create({
      data: {
        userId: params.actorId,
        action: "USER_UPDATED",
        entityType: "User",
        entityId: params.userId,
        details: {
          remarks: `Updated profile for ${params.existing.name}`,
          changedFields: [...changedFields],
          emailVerificationReset: plan.emailChanged,
        },
      },
    }),
    ...(plan.emailChanged
      ? [
          prisma.auditLog.create({
            data: {
              userId: params.actorId,
              action: "USER_EMAIL_VERIFICATION_RESET",
              entityType: "User",
              entityId: params.userId,
              details: {
                reason: "Email address changed by an administrator; the new address is not verified.",
                previousEmailVerified: params.existing.emailVerified,
                selfEdit: params.actorId === params.userId,
              },
            },
          }),
        ]
      : []),
  ]);
  return plan;
}
