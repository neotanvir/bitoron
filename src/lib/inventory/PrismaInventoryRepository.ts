import "server-only";
import { prisma } from "@/lib/prisma";

export class OutOfStockError extends Error {
  constructor(message = "Insufficient inventory available") {
    super(message);
    this.name = "OutOfStockError";
  }
}

export class PrismaInventoryRepository {
  /**
   * Fetches inventory record for a product variant.
   */
  public async findByVariant(variantId: string) {
    return prisma.inventory.findUnique({
      where: { variantId },
      include: {
        variant: {
          select: { id: true, name: true, sku: true, price: true, product: { select: { id: true, name: true } } },
        },
      },
    });
  }

  /**
   * Atomically reserves stock for checkout.
   * Enforces invariant: Reserved Stock <= Physical Stock (Available Stock >= quantity).
   */
  public async reserveStock(
    variantId: string,
    quantity: number,
    orderId?: string,
    actorId?: string,
  ) {
    if (quantity <= 0) {
      throw new Error("Reservation quantity must be positive");
    }

    return prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.findUnique({ where: { variantId } });
      if (!inv) {
        throw new Error(`Inventory record for variant '${variantId}' not found`);
      }

      const available = inv.quantity - inv.reserved;
      if (available < quantity) {
        throw new OutOfStockError(
          `Insufficient stock available for variant '${variantId}'. Requested: ${quantity}, Available: ${available}`,
        );
      }

      const updated = await tx.inventory.update({
        where: { variantId },
        data: {
          reserved: { increment: quantity },
        },
      });

      await tx.inventoryLog.create({
        data: {
          inventoryId: inv.id,
          variantId,
          quantityDelta: 0,
          reservedDelta: quantity,
          quantityAfter: updated.quantity,
          reservedAfter: updated.reserved,
          reason: "ORDER_RESERVATION",
          referenceId: orderId ?? null,
          actorId: actorId ?? null,
        },
      });

      return updated;
    });
  }

  /**
   * Atomically commits a reservation upon order fulfillment (decrements physical stock and reserved count).
   */
  public async commitReservation(
    variantId: string,
    quantity: number,
    orderId?: string,
    actorId?: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.findUnique({ where: { variantId } });
      if (!inv) {
        throw new Error(`Inventory record for variant '${variantId}' not found`);
      }

      const updated = await tx.inventory.update({
        where: { variantId },
        data: {
          quantity: { decrement: quantity },
          reserved: { decrement: Math.min(inv.reserved, quantity) },
        },
      });

      await tx.inventoryLog.create({
        data: {
          inventoryId: inv.id,
          variantId,
          quantityDelta: -quantity,
          reservedDelta: -Math.min(inv.reserved, quantity),
          quantityAfter: updated.quantity,
          reservedAfter: updated.reserved,
          reason: "ORDER_FULFILLED_COMMIT",
          referenceId: orderId ?? null,
          actorId: actorId ?? null,
        },
      });

      return updated;
    });
  }

  /**
   * Atomically releases a reservation upon order cancellation or timeout.
   */
  public async releaseReservation(
    variantId: string,
    quantity: number,
    orderId?: string,
    actorId?: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.findUnique({ where: { variantId } });
      if (!inv) {
        throw new Error(`Inventory record for variant '${variantId}' not found`);
      }

      const releaseQty = Math.min(inv.reserved, quantity);

      const updated = await tx.inventory.update({
        where: { variantId },
        data: {
          reserved: { decrement: releaseQty },
        },
      });

      await tx.inventoryLog.create({
        data: {
          inventoryId: inv.id,
          variantId,
          quantityDelta: 0,
          reservedDelta: -releaseQty,
          quantityAfter: updated.quantity,
          reservedAfter: updated.reserved,
          reason: "ORDER_CANCELLED_RELEASE",
          referenceId: orderId ?? null,
          actorId: actorId ?? null,
        },
      });

      return updated;
    });
  }

  /**
   * Adjusts physical quantity with audit log record.
   */
  public async adjustQuantity(
    variantId: string,
    delta: number,
    reason: string = "MANUAL_ADJUSTMENT",
    actorId?: string,
  ) {
    return prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.findUnique({ where: { variantId } });
      if (!inv) {
        throw new Error(`Inventory record for variant '${variantId}' not found`);
      }

      const updated = await tx.inventory.update({
        where: { variantId },
        data: {
          quantity: { increment: delta },
        },
      });

      await tx.inventoryLog.create({
        data: {
          inventoryId: inv.id,
          variantId,
          quantityDelta: delta,
          reservedDelta: 0,
          quantityAfter: updated.quantity,
          reservedAfter: updated.reserved,
          reason,
          actorId: actorId ?? null,
        },
      });

      return updated;
    });
  }
}
