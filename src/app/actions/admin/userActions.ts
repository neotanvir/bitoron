"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuthService } from "@/lib/auth/AuthService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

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
 * Read-only — accessible by ADMIN, SUPER_ADMIN, and MANAGER (Phase 2C-A:
 * MANAGER's operational read-only slice). Every write action in this file
 * (update, suspend/reactivate) remains ADMIN/SUPER_ADMIN-only below.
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

/** Updates a customer/reseller's core profile fields. */
export async function updateAdminUserAction(
  input: UpdateAdminUserInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const existing = await prisma.user.findUnique({ where: { id: input.userId } });
    if (!existing) {
      return { success: false, error: "User not found." };
    }

    await prisma.user.update({
      where: { id: input.userId },
      data: {
        name: input.name !== undefined ? input.name.trim() : existing.name,
        email: input.email !== undefined ? input.email?.trim() || null : existing.email,
        phone: input.phone !== undefined ? input.phone.trim() : existing.phone,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "USER_UPDATED",
      targetType: "User",
      targetId: input.userId,
      remarks: `Updated profile for ${existing.name}`,
    });

    revalidatePath("/admin/customers");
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
 */
export async function setUserStatusAction(
  userId: string,
  status: "ACTIVE" | "SUSPENDED",
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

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
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to update user status.");
  }
}
