"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { canManageUser } from "@/lib/admin/rbac";
import { applyAdminUserProfileUpdate } from "@/lib/admin/userProfileUpdate";
import { AuthService } from "@/lib/auth/AuthService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { auth } from "@/lib/auth/betterAuth";
import { isPhoneEmail, normalizePhone } from "@/lib/auth/validation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { randomBytes } from "crypto";
// Better Auth's own hasher — matches what the login flow actually verifies
// against (see prisma/seed.ts's comment on why this must not be a different
// algorithm). Only ever used here to set an unguessable, never-displayed
// initial password that the created user immediately resets via email.
import { hashPassword } from "@better-auth/utils/password";

function handleActionError(error: unknown, fallbackMessage: string): { success: false; error: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = error.meta?.target;
    const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");
    if (targetStr.includes("email")) return { success: false, error: "Email already in use." };
    if (targetStr.includes("phone")) return { success: false, error: "Phone number already in use." };
    return { success: false, error: "A user with these unique details already exists." };
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { success: false, error: message };
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  avatarUrl: string | null;
  createdAt: string;
}

/**
 * Fetches all users from Prisma with their primary role.
 * Read-only — accessible by ADMIN, SUPER_ADMIN, and MANAGER. Every write
 * action in this file additionally checks `canManageUser` against the
 * target's roles (Phase 2C-B hierarchy rule) before proceeding.
 */
export async function getAdminUsersAction(params?: {
  search?: string;
  role?: string;
  status?: string;
}): Promise<{
  success: boolean;
  users: AdminUserRow[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    const query = params?.search?.trim().toLowerCase();

    const dbUsers = await prisma.user.findMany({
      where: {
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { email: { contains: query, mode: "insensitive" } },
                { phone: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(params?.status ? { status: params.status as never } : {}),
      },
      include: {
        roles: {
          include: { role: true },
          orderBy: { assignedAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const users: AdminUserRow[] = dbUsers
      .filter((u) => {
        if (!params?.role) return true;
        return u.roles.some((r) => r.role.name === params.role);
      })
      .map((u) => {
        // Pick the most privileged role for display
        const rolePriority = ["SUPER_ADMIN", "ADMIN", "MANAGER", "RESELLER", "CUSTOMER"];
        const primaryRole =
          u.roles
            .map((r) => r.role.name)
            .sort((a, b) => rolePriority.indexOf(a) - rolePriority.indexOf(b))[0] ?? "CUSTOMER";

        return {
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: primaryRole,
          status: u.status,
          avatarUrl: u.avatarUrl,
          createdAt: u.createdAt.toISOString(),
        };
      });

    return { success: true, users };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch users.";
    return { success: false, users: [], error: message };
  }
}

export interface UpdateAdminUserInput {
  userId: string;
  name?: string;
  email?: string | null;
  phone?: string;
}

/**
 * Updates a user's core profile fields (name/email/phone).
 * Phase 2C-B hierarchy rule: SUPER_ADMIN may edit anyone; ADMIN may edit
 * anyone except a SUPER_ADMIN; MANAGER may edit only a RESELLER/CUSTOMER
 * (never an ADMIN, MANAGER, or SUPER_ADMIN) — see `canManageUser`.
 */
export async function updateAdminUserAction(
  input: UpdateAdminUserInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    const existing = await prisma.user.findUnique({
      where: { id: input.userId },
      include: { roles: { include: { role: true } } },
    });
    if (!existing) {
      return { success: false, error: "User not found." };
    }

    if (!canManageUser(admin.roles, existing.roles.map((r) => r.role.name))) {
      return { success: false, error: "You don't have permission to manage this user." };
    }

    // Changing the email resets verification (for every target, including SUPER_ADMINs and
    // self-edits) and is audited in the same transaction — see lib/admin/userProfileUpdate.ts.
    await applyAdminUserProfileUpdate(prisma, {
      actorId: admin.id,
      userId: input.userId,
      existing: { name: existing.name, email: existing.email, phone: existing.phone, emailVerified: existing.emailVerified },
      input: { name: input.name, email: input.email, phone: input.phone },
    });

    revalidatePath("/admin/customers");
    revalidatePath("/admin/users");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to update user.");
  }
}

/**
 * Suspends (revoking all active sessions) or reactivates a user. There is no
 * hard-delete path for user accounts — "Delete" in the admin UI maps to this
 * suspend action, never to removing the database row.
 *
 * Last-administrator protection (Phase 2C-A safety fix A): an admin can
 * never suspend their own account, and the last active SUPER_ADMIN can never
 * be suspended by anyone — both would leave the platform with no one able to
 * manage roles or reverse the suspension.
 *
 * Phase 2C-B hierarchy rule: SUPER_ADMIN may act on anyone; ADMIN may act on
 * anyone except a SUPER_ADMIN; MANAGER may act only on a RESELLER/CUSTOMER —
 * see `canManageUser`. Applies to both suspend and reactivate.
 */
export async function setUserStatusAction(
  userId: string,
  status: "ACTIVE" | "SUSPENDED",
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    if (status === "SUSPENDED" && userId === admin.id) {
      return { success: false, error: "You cannot suspend your own account." };
    }

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
    if (!existing) {
      return { success: false, error: "User not found." };
    }

    if (!canManageUser(admin.roles, existing.roles.map((r) => r.role.name))) {
      return {
        success: false,
        error: "You don't have permission to manage this user. Only a SUPER_ADMIN can suspend, reactivate, or manage ADMIN or MANAGER accounts.",
      };
    }

    if (status === "SUSPENDED" && existing.roles.some((r) => r.role.name === "SUPER_ADMIN")) {
      const otherActiveSuperAdmins = await prisma.userRole.count({
        where: {
          role: { name: "SUPER_ADMIN" },
          userId: { not: userId },
          user: { status: "ACTIVE" },
        },
      });
      if (otherActiveSuperAdmins === 0) {
        return {
          success: false,
          error: "Cannot suspend the last active SUPER_ADMIN. Promote another user to SUPER_ADMIN first.",
        };
      }
    }

    if (status === "SUSPENDED") {
      // Updates status AND revokes all active sessions in one transaction.
      await AuthService.suspendUser(userId, admin.id);
    } else {
      await prisma.user.update({ where: { id: userId }, data: { status: "ACTIVE" } });
      await AuditLogService.logAction({
        actorId: admin.id,
        action: "USER_REACTIVATED",
        targetType: "User",
        targetId: userId,
        remarks: `Reactivated ${existing.name}`,
      });
    }

    revalidatePath("/admin/customers");
    revalidatePath("/admin/users");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to update user status.");
  }
}

// ---------------------------------------------------------------------------
// Admin User Management Portal — detail view, create, session revoke,
// password-reset trigger. Every write below applies the same
// `canManageUser` hierarchy rule as `setUserStatusAction`/
// `updateAdminUserAction` above.
// ---------------------------------------------------------------------------

export interface AdminUserDetail {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  roles: string[];
  status: string;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
  reseller: { id: string; status: string; storeName: string | null } | null;
  /** Whether the *viewer* is allowed to act on this user — informational for
   * the UI; every write action re-checks this server-side regardless. */
  canManage: boolean;
}

/** Fetches full detail for one user, for the admin user-detail view. */
export async function getAdminUserDetailAction(
  userId: string,
): Promise<{ success: boolean; user: AdminUserDetail | null; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    const record = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: { include: { role: true }, orderBy: { assignedAt: "asc" } },
        reseller: { select: { id: true, status: true, storeName: true } },
      },
    });
    if (!record) {
      return { success: false, user: null, error: "User not found." };
    }

    const roles = record.roles.map((r) => r.role.name);

    return {
      success: true,
      user: {
        id: record.id,
        name: record.name,
        email: isPhoneEmail(record.email) ? null : record.email,
        phone: record.phone,
        roles,
        status: record.status,
        emailVerified: record.emailVerified,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
        reseller: record.reseller,
        canManage: canManageUser(admin.roles, roles),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load user.";
    return { success: false, user: null, error: message };
  }
}

export interface CreateAdminUserInput {
  name: string;
  phone: string;
  email?: string | null;
  role: string;
}

/**
 * Creates a new user account with an assigned role. ADMIN/SUPER_ADMIN only
 * — creating an identity and granting it a role is provisioning, not the
 * kind of day-to-day operational action MANAGER is scoped to.
 *
 * No password is ever chosen or seen by the admin: a random, unguessable
 * password is generated and hashed with Better Auth's own hasher (matching
 * what login actually verifies against — see prisma/seed.ts), then
 * immediately discarded from memory. The created user can only ever sign in
 * after completing the password-reset email this action triggers.
 */
export async function createAdminUserAction(
  input: CreateAdminUserInput,
): Promise<{ success: boolean; userId?: string; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const name = input.name.trim();
    // Normalized to the same canonical local form (`01XXXXXXXXX`) that every
    // other write path (self-registration, checkout) uses, so the `phone`
    // unique constraint actually catches the same real-world number entered
    // as +8801…/8801…/01… — otherwise this admin-only path could create a
    // second account for a phone that already exists under a different role.
    const phone = normalizePhone(input.phone.trim());
    const email = input.email?.trim() || null;
    const role = input.role;

    if (!name) return { success: false, error: "Name is required." };
    if (!phone) return { success: false, error: "Phone number is required." };
    if (!role) return { success: false, error: "Role is required." };

    if (role === "SUPER_ADMIN" && !admin.roles.includes("SUPER_ADMIN")) {
      return { success: false, error: "Only a SUPER_ADMIN can create a SUPER_ADMIN account." };
    }

    const roleRecord = await prisma.role.findUnique({ where: { name: role } });
    if (!roleRecord) {
      return { success: false, error: `Role '${role}' is not configured.` };
    }

    const randomPassword = randomBytes(24).toString("hex");
    const passwordHash = await hashPassword(randomPassword);

    const userId = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name, phone, email, status: "ACTIVE", passwordHash },
      });

      await tx.account.create({
        data: {
          id: `acc_${user.id}`,
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });

      await tx.userRole.create({ data: { userId: user.id, roleId: roleRecord.id } });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "USER_CREATED",
          entityType: "User",
          entityId: user.id,
          details: { name, phone, email, role },
        },
      });

      return user.id;
    });

    // Best-effort: let the new user set their own password via the existing
    // reset-password flow. Never blocks account creation on the email going
    // out, and never sends to a non-deliverable placeholder.
    if (email && !isPhoneEmail(email) && email !== "guest@bitoron.bd") {
      try {
        await auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" } });
      } catch (error) {
        console.error("[createAdminUserAction] Failed to trigger initial password-reset email:", error);
      }
    }

    revalidatePath("/admin/users");
    return { success: true, userId };
  } catch (error) {
    return handleActionError(error, "Failed to create user.");
  }
}

/**
 * Revokes every active session for a user, without changing their status or
 * role. Same hierarchy rule as suspend/edit. A user cannot revoke their own
 * sessions through this action (would just log the actor out mid-task —
 * blocked for the same reason self-suspend is blocked, not a security gap).
 */
export async function revokeUserSessionsAction(
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    if (userId === admin.id) {
      return { success: false, error: "You cannot revoke your own sessions here." };
    }

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
    if (!existing) {
      return { success: false, error: "User not found." };
    }

    if (!canManageUser(admin.roles, existing.roles.map((r) => r.role.name))) {
      return { success: false, error: "You don't have permission to manage this user." };
    }

    await prisma.$transaction([
      prisma.session.deleteMany({ where: { userId } }),
      prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "SESSIONS_REVOKED",
          entityType: "User",
          entityId: userId,
          details: { remarks: `Revoked all active sessions for ${existing.name}` },
        },
      }),
    ]);

    revalidatePath("/admin/users");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to revoke sessions.");
  }
}

/**
 * Triggers the existing forgot-password email flow on a user's behalf — the
 * admin never sees, sets, or touches the password itself. Same hierarchy
 * rule as suspend/edit. Fails clearly (not silently) when the target has no
 * real, deliverable email, since there is no SMS fallback in this system.
 */
export async function triggerPasswordResetAction(
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    const existing = await prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: true } } },
    });
    if (!existing) {
      return { success: false, error: "User not found." };
    }

    if (!canManageUser(admin.roles, existing.roles.map((r) => r.role.name))) {
      return { success: false, error: "You don't have permission to manage this user." };
    }

    if (!existing.email || isPhoneEmail(existing.email) || existing.email === "guest@bitoron.bd") {
      return {
        success: false,
        error: "This user has no email on file, so a password-reset link can't be sent.",
      };
    }

    await auth.api.requestPasswordReset({ body: { email: existing.email, redirectTo: "/reset-password" } });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "PASSWORD_RESET_TRIGGERED",
      targetType: "User",
      targetId: userId,
      remarks: `Triggered a password-reset email for ${existing.name}`,
    });

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to send password-reset email.";
    return { success: false, error: message };
  }
}
