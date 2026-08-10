"use server";

import { prisma } from "@/lib/prisma";
import { resolveOrderAccess } from "@/lib/orders/orderAccess";
import { resolveActors, type ResolvedActor } from "@/lib/admin/actorResolution";
import { revalidatePath } from "next/cache";

export interface OrderNoteEntry {
  id: string;
  note: string;
  authorRole: "ADMIN" | "RESELLER";
  isPrivate: boolean;
  createdAt: string;
  createdByName: string | null;
  /** The author's actual current role (may differ from `authorRole` for a
   * MANAGER, who is stored as `authorRole: "ADMIN"` since the DB enum has
   * no MANAGER value — this is the real one, resolved at read time). */
  createdByRole: ResolvedActor["role"];
}

/**
 * Loads the note thread for an order.
 * - ADMIN/SUPER_ADMIN see every note, including private admin-only ones.
 * - MANAGER and RESELLER only ever see notes explicitly marked
 *   visible/operational (`isPrivate: false`) — MANAGER never sees private
 *   admin-only notes (Phase 3A decision: MANAGER gets operational
 *   visibility only, no financial or internal-admin content).
 */
export async function getOrderNoteThreadAction(
  orderId: string,
): Promise<{ success: boolean; notes: OrderNoteEntry[]; error?: string }> {
  try {
    const { actorKind } = await resolveOrderAccess(orderId);
    const notes = await prisma.orderNote.findMany({
      where: { orderId, ...(actorKind === "ADMIN" ? {} : { isPrivate: false }) },
      orderBy: { createdAt: "asc" },
    });

    const actors = await resolveActors(notes.map((n) => n.createdBy));

    return {
      success: true,
      notes: notes.map((n) => {
        const actor = n.createdBy ? actors.get(n.createdBy) : undefined;
        return {
          id: n.id,
          note: n.note,
          authorRole: n.authorRole,
          isPrivate: n.isPrivate,
          createdAt: n.createdAt.toISOString(),
          createdByName: actor?.name ?? null,
          createdByRole: actor?.role ?? null,
        };
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load order notes.";
    return { success: false, notes: [], error: message };
  }
}

/**
 * Adds a note to an order's thread.
 * - ADMIN/SUPER_ADMIN notes default to private (internal-only) unless
 *   `visibleToReseller` is set.
 * - MANAGER notes are always operational/visible — MANAGER can never create
 *   a private admin-only note (Phase 3A decision). Stored with
 *   `authorRole: "ADMIN"` (the DB enum has no MANAGER value — no schema
 *   change per the Phase 3A constraint); the note-thread UI resolves and
 *   shows the real role via `createdByRole` above, so this is never
 *   user-visible as a misattribution.
 * - RESELLER notes are always visible to admin (there's no "private from
 *   admin" concept for a reseller's own notes).
 */
export async function addOrderNoteAction(input: {
  orderId: string;
  note: string;
  visibleToReseller?: boolean;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { requester, actorKind } = await resolveOrderAccess(input.orderId);
    const note = input.note.trim();
    if (!note) return { success: false, error: "Note cannot be empty." };

    await prisma.orderNote.create({
      data: {
        orderId: input.orderId,
        note,
        authorRole: actorKind === "RESELLER" ? "RESELLER" : "ADMIN",
        isPrivate: actorKind === "ADMIN" ? !input.visibleToReseller : false,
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
