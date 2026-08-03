"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";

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
 * Only accessible by ADMIN and SUPER_ADMIN.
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
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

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
