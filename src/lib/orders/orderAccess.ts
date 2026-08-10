import "server-only";
import { prisma } from "@/lib/prisma";
import { requireRole, type AuthenticatedUser } from "@/lib/auth/serverAuth";

export type OrderActorKind = "ADMIN" | "MANAGER" | "RESELLER";

export interface OrderAccess {
  requester: AuthenticatedUser;
  actorKind: OrderActorKind;
}

/**
 * Shared access/ownership check for order-scoped reads/writes (notes,
 * timeline) — extracted so both `orderNoteActions.ts` and
 * `orderTimelineActions.ts` apply the exact same rule instead of two
 * independently-maintained copies.
 *
 * - ADMIN/SUPER_ADMIN may access any order.
 * - MANAGER may access any order too (Phase 3A: operational order
 *   visibility), but callers must still apply their own restriction on top
 *   for anything beyond read/operational-note access — see
 *   `orderNoteActions.ts`'s non-private-only scoping for MANAGER.
 * - RESELLER may only access an order they own (`Order.resellerId` matches
 *   their own `Reseller` row) — never another reseller's order.
 */
export async function resolveOrderAccess(orderId: string): Promise<OrderAccess> {
  const requester = await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER", "RESELLER"]);

  if (requester.roles.includes("ADMIN") || requester.roles.includes("SUPER_ADMIN")) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!order) throw new Error("Order not found.");
    return { requester, actorKind: "ADMIN" };
  }

  if (requester.roles.includes("MANAGER")) {
    const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!order) throw new Error("Order not found.");
    return { requester, actorKind: "MANAGER" };
  }

  const reseller = await prisma.reseller.findUnique({ where: { userId: requester.id } });
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, resellerId: true } });
  if (!order || !reseller || order.resellerId !== reseller.id) {
    throw new Error("Order not found or not accessible.");
  }
  return { requester, actorKind: "RESELLER" };
}
