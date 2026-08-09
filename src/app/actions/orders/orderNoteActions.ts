"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";

export interface OrderNoteEntry {
  id: string;
  note: string;
  authorRole: "ADMIN" | "RESELLER";
  isPrivate: boolean;
  createdAt: string;
}

/**
 * Shared access check for the order note thread — admins may read/write any
 * order; a reseller may only read/write notes on an order they own
 * (`Order.resellerId` matches their own Reseller row), never another
 * reseller's order.
 */
async function resolveOrderNoteAccess(orderId: string) {
  const requester = await requireRole(["ADMIN", "SUPER_ADMIN", "RESELLER"]);
  const isAdmin = requester.roles.includes("ADMIN") || requester.roles.includes("SUPER_ADMIN");

  if (isAdmin) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!order) throw new Error("Order not found.");
    return { requester, isAdmin: true as const };
  }

  const reseller = await prisma.reseller.findUnique({ where: { userId: requester.id } });
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, resellerId: true } });
  if (!order || !reseller || order.resellerId !== reseller.id) {
    throw new Error("Order not found or not accessible.");
  }
  return { requester, isAdmin: false as const };
}

/**
 * Loads the note thread for an order. Admins see every note (private
 * internal notes included); resellers only ever see notes explicitly marked
 * visible-to-reseller (`isPrivate: false`).
 */
export async function getOrderNoteThreadAction(
  orderId: string,
): Promise<{ success: boolean; notes: OrderNoteEntry[]; error?: string }> {
  try {
    const { isAdmin } = await resolveOrderNoteAccess(orderId);
    const notes = await prisma.orderNote.findMany({
      where: { orderId, ...(isAdmin ? {} : { isPrivate: false }) },
      orderBy: { createdAt: "asc" },
    });
    return {
      success: true,
      notes: notes.map((n) => ({
        id: n.id,
        note: n.note,
        authorRole: n.authorRole,
        isPrivate: n.isPrivate,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load order notes.";
    return { success: false, notes: [], error: message };
  }
}

/**
 * Adds a note to an order's thread. Admin notes default to private
 * (internal-only) unless `visibleToReseller` is set; reseller notes are
 * always visible to admin (there's no "private from admin" concept for a
 * reseller's own notes).
 */
export async function addOrderNoteAction(input: {
  orderId: string;
  note: string;
  visibleToReseller?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { requester, isAdmin } = await resolveOrderNoteAccess(input.orderId);
    const note = input.note.trim();
    if (!note) return { success: false, error: "Note cannot be empty." };

    await prisma.orderNote.create({
      data: {
        orderId: input.orderId,
        note,
        authorRole: isAdmin ? "ADMIN" : "RESELLER",
        isPrivate: isAdmin ? !input.visibleToReseller : false,
        createdBy: requester.id,
      },
    });

    revalidatePath("/admin/orders");
    revalidatePath("/reseller");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add note.";
    return { success: false, error: message };
  }
}
