"use server";

import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth/serverAuth";
import { ROLE_VALUES, type Role } from "@/lib/admin/rbac";
import { revalidatePath } from "next/cache";

export interface RoleAssignableUserRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  roles: string[];
  status: string;
}

/**
 * Lists users with their full role-name array (not the collapsed "primary
 * role" `getAdminUsersAction` returns) — the role-management UI needs to
 * show and change the actual assignment.
 */
export async function getRoleAssignableUsersAction(params?: {
  search?: string;
}): Promise<{ success: boolean; users: RoleAssignableUserRow[]; error?: string }> {
  try {
    await requirePermission("role.assign");

    const query = params?.search?.trim().toLowerCase();

    const dbUsers = await prisma.user.findMany({
      where: query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" } },
              { email: { contains: query, mode: "insensitive" } },
              { phone: { contains: query, mode: "insensitive" } },
            ],
          }
        : {},
      include: {
        roles: { include: { role: true }, orderBy: { assignedAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const users: RoleAssignableUserRow[] = dbUsers.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      roles: u.roles.map((r) => r.role.name),
      status: u.status,
    }));

    return { success: true, users };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch users.";
    return { success: false, users: [], error: message };
  }
}

/**
 * Grants `newRole` to `userId`, replacing any role(s) they currently hold.
 * SUPER_ADMIN-only (enforced via the `role.assign` permission, seeded only
 * to SUPER_ADMIN — see prisma/seedRbac.ts). This is the sole runtime path
 * that can grant ADMIN/MANAGER/SUPER_ADMIN in the whole codebase.
 *
 * Safety rules (non-negotiable, not just validation — see Phase 2C-A audit):
 * - An actor cannot change their own role through this action (prevents
 *   accidental self-lockout; a second SUPER_ADMIN must do it).
 * - Demoting/removing the last active SUPER_ADMIN is refused.
 * - The target's active sessions are revoked in the same transaction as the
 *   role change, so the new role takes effect immediately — no cookie-cache
 *   window where a stale session still carries old permissions.
 */
export async function changeUserRoleAction(input: {
  userId: string;
  newRole: Role;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requirePermission("role.assign");

    if (!ROLE_VALUES.includes(input.newRole)) {
      return { success: false, error: "Invalid role." };
    }

    if (input.userId === admin.id) {
      return { success: false, error: "You cannot change your own role. Ask another SUPER_ADMIN to do it." };
    }

    const target = await prisma.user.findUnique({
      where: { id: input.userId },
      include: { roles: { include: { role: true } } },
    });
    if (!target) {
      return { success: false, error: "User not found." };
    }

    const currentRoleNames = target.roles.map((r) => r.role.name);
    const targetIsSuperAdmin = currentRoleNames.includes("SUPER_ADMIN");

    if (targetIsSuperAdmin && input.newRole !== "SUPER_ADMIN") {
      const otherSuperAdmins = await prisma.userRole.count({
        where: {
          role: { name: "SUPER_ADMIN" },
          userId: { not: target.id },
        },
      });
      if (otherSuperAdmins === 0) {
        return {
          success: false,
          error: "Cannot demote the last SUPER_ADMIN. Promote another user to SUPER_ADMIN first.",
        };
      }
    }

    const newRoleRecord = await prisma.role.findUnique({ where: { name: input.newRole } });
    if (!newRoleRecord) {
      return { success: false, error: `Role '${input.newRole}' is not configured.` };
    }

    await prisma.$transaction([
      prisma.userRole.deleteMany({ where: { userId: target.id } }),
      prisma.userRole.create({ data: { userId: target.id, roleId: newRoleRecord.id } }),
      prisma.session.deleteMany({ where: { userId: target.id } }),
      prisma.auditLog.create({
        data: {
          userId: admin.id,
          action: "ROLE_CHANGED",
          entityType: "User",
          entityId: target.id,
          details: {
            fromRoles: currentRoleNames,
            toRole: input.newRole,
            reason: input.reason ?? null,
          },
        },
      }),
    ]);

    revalidatePath("/admin/settings/roles");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to change user role.";
    return { success: false, error: message };
  }
}
