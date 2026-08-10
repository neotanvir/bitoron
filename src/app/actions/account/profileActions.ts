"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/serverAuth";
import { isPhoneEmail } from "@/lib/auth/validation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

export interface OwnProfileData {
  id: string;
  name: string;
  phone: string;
  /** `null` for phone-only accounts — the internal sentinel email is never exposed. */
  email: string | null;
  emailVerified: boolean;
}

function handleActionError(error: unknown, fallbackMessage: string): { success: false; error: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = error.meta?.target;
    const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");
    if (targetStr.includes("phone")) return { success: false, error: "That phone number is already in use." };
    return { success: false, error: "That value is already in use." };
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { success: false, error: message };
}

/**
 * Loads the signed-in user's own name/phone/email — role-agnostic, scoped
 * strictly to `identity.id`. Backs the shared PersonalInfoForm rendered on
 * `/profile`, `/admin/settings/profile`, and `/reseller/settings`.
 */
export async function getOwnProfileAction(): Promise<{
  success: boolean;
  profile: OwnProfileData | null;
  error?: string;
}> {
  try {
    const identity = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: identity.id },
      select: { id: true, name: true, phone: true, email: true, emailVerified: true },
    });
    if (!user) {
      return { success: false, profile: null, error: "User not found." };
    }
    return {
      success: true,
      profile: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: isPhoneEmail(user.email) ? null : user.email,
        emailVerified: user.emailVerified,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load profile.";
    return { success: false, profile: null, error: message };
  }
}

/**
 * Updates the signed-in user's own name/phone. Never touches `email` —
 * email changes go through Better Auth's verification-gated `changeEmail`
 * flow instead (see `betterAuth.ts`'s `user.changeEmail` config), never an
 * instant write. Scoped to `where: { id: identity.id }` — a user can only
 * ever edit their own record through this action, regardless of role.
 */
export async function updateOwnProfileAction(input: {
  name: string;
  phone: string;
}): Promise<{ success: boolean; profile?: OwnProfileData; error?: string }> {
  try {
    const identity = await requireAuth();

    const name = input.name.trim();
    const phone = input.phone.trim();
    if (!name) return { success: false, error: "Name is required." };
    if (!phone) return { success: false, error: "Phone number is required." };

    const updated = await prisma.user.update({
      where: { id: identity.id },
      data: { name, phone },
      select: { id: true, name: true, phone: true, email: true, emailVerified: true },
    });

    revalidatePath("/profile");
    revalidatePath("/admin/settings/profile");
    revalidatePath("/reseller/settings");

    return {
      success: true,
      profile: {
        id: updated.id,
        name: updated.name,
        phone: updated.phone,
        email: isPhoneEmail(updated.email) ? null : updated.email,
        emailVerified: updated.emailVerified,
      },
    };
  } catch (error) {
    return handleActionError(error, "Failed to update profile.");
  }
}
