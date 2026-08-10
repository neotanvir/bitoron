"use server";

import { prisma } from "@/lib/prisma";
import { resolveOrderAccess } from "@/lib/orders/orderAccess";
import { resolveActors, type ResolvedActor } from "@/lib/admin/actorResolution";

export interface OrderTimelineEntry {
  id: string;
  status: string;
  financialStatus: string;
  title: string;
  description: string | null;
  createdAt: string;
  createdByName: string | null;
  createdByRole: ResolvedActor["role"];
}

/**
 * Loads the real, database-sourced status history for an order — every
 * `OrderTimeline` row written on creation and each status transition
 * (`OrderService.updateOrderStatus`, `PrismaOrderRepository`, the reseller
 * order-creation path), which until Phase 3A was written but never read by
 * any UI. Same ownership rule as the order-note thread: ADMIN/SUPER_ADMIN
 * see any order, MANAGER sees any order (operational visibility), RESELLER
 * only their own.
 */
export async function getOrderTimelineAction(
  orderId: string,
): Promise<{ success: boolean; entries: OrderTimelineEntry[]; error?: string }> {
  try {
    await resolveOrderAccess(orderId);

    const rows = await prisma.orderTimeline.findMany({
      where: { orderId },
      orderBy: { createdAt: "asc" },
    });

    const actors = await resolveActors(rows.map((r) => r.createdBy));

    return {
      success: true,
      entries: rows.map((r) => {
        const actor = r.createdBy ? actors.get(r.createdBy) : undefined;
        return {
          id: r.id,
          status: r.status,
          financialStatus: r.financialStatus,
          title: r.title,
          description: r.description,
          createdAt: r.createdAt.toISOString(),
          createdByName: actor?.name ?? null,
          createdByRole: actor?.role ?? null,
        };
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load order timeline.";
    return { success: false, entries: [], error: message };
  }
}
