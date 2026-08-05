"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";

export interface AdminNotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
}

export async function getAdminNotificationsAction(): Promise<{
  success: boolean;
  notifications: AdminNotificationItem[];
  error?: string;
}> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);
    const notifications = await prisma.notification.findMany({
      where: { userId: admin.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return {
      success: true,
      notifications: notifications.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        type: n.type,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load notifications.";
    return { success: false, notifications: [], error: message };
  }
}

export async function markNotificationReadAction(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);
    await prisma.notification.updateMany({
      where: { id, userId: admin.id },
      data: { readAt: new Date() },
    });
    revalidatePath("/admin/notifications");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update notification.";
    return { success: false, error: message };
  }
}

export async function markAllNotificationsReadAction(): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);
    await prisma.notification.updateMany({
      where: { userId: admin.id, readAt: null },
      data: { readAt: new Date() },
    });
    revalidatePath("/admin/notifications");
    revalidatePath("/admin");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update notifications.";
    return { success: false, error: message };
  }
}
