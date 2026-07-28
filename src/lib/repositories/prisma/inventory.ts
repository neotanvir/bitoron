import { prisma } from "@/lib/db/prisma";
import type { ID, Inventory } from "@/lib/database";
import type { InventoryRepository } from "../catalog";
import type { CreateInput, PaginatedResult, UpdateInput } from "../base";
import type { Inventory as PrismaInventory } from "@prisma/client";

function mapPrismaInventory(inv: PrismaInventory): Inventory {
  return {
    id: inv.id,
    variantId: inv.variantId,
    quantity: inv.quantity,
    reserved: inv.reserved,
    reorderLevel: inv.reorderLevel,
    warehouseCode: inv.warehouseCode,
    createdAt: inv.createdAt,
    updatedAt: inv.updatedAt,
  };
}

export class PrismaInventoryRepository implements InventoryRepository {
  async findById(id: ID): Promise<Inventory | null> {
    const item = await prisma.inventory.findUnique({ where: { id } });
    return item ? mapPrismaInventory(item) : null;
  }

  async findByVariant(variantId: ID): Promise<Inventory | null> {
    const item = await prisma.inventory.findUnique({ where: { variantId } });
    return item ? mapPrismaInventory(item) : null;
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Inventory>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 50;

    const [items, total] = await Promise.all([
      prisma.inventory.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { updatedAt: "desc" },
      }),
      prisma.inventory.count(),
    ]);

    return {
      items: items.map(mapPrismaInventory),
      total,
      page,
      pageSize,
    };
  }

  async create(input: CreateInput<Inventory>): Promise<Inventory> {
    const item = await prisma.inventory.create({
      data: {
        variantId: input.variantId,
        quantity: input.quantity ?? 0,
        reserved: input.reserved ?? 0,
        reorderLevel: input.reorderLevel ?? 0,
        warehouseCode: input.warehouseCode,
      },
    });
    return mapPrismaInventory(item);
  }

  async update(id: ID, input: UpdateInput<Inventory>): Promise<Inventory> {
    const item = await prisma.inventory.update({
      where: { id },
      data: input,
    });
    return mapPrismaInventory(item);
  }

  async delete(id: ID): Promise<void> {
    await prisma.inventory.delete({ where: { id } });
  }

  /**
   * Adjusts physical on-hand quantity atomically inside a SQL transaction.
   * Prevents stock from dropping below zero and writes an immutable InventoryLog.
   */
  async adjustQuantity(
    variantId: ID,
    delta: number,
    reason: string = "STOCK_ADJUSTMENT",
    actorId?: string,
    referenceId?: string
  ): Promise<Inventory> {
    return prisma.$transaction(async (tx) => {
      let existing = await tx.inventory.findUnique({ where: { variantId } });
      if (!existing) {
        existing = await tx.inventory.create({
          data: { variantId, quantity: 0, reserved: 0 },
        });
      }

      const newQuantity = existing.quantity + delta;
      if (newQuantity < 0) {
        throw new Error(`Insufficient stock. Current: ${existing.quantity}, requested change: ${delta}`);
      }

      const updated = await tx.inventory.update({
        where: { variantId },
        data: { quantity: newQuantity },
      });

      await tx.inventoryLog.create({
        data: {
          inventoryId: updated.id,
          variantId: updated.variantId,
          quantityDelta: delta,
          reservedDelta: 0,
          quantityAfter: updated.quantity,
          reservedAfter: updated.reserved,
          reason,
          actorId,
          referenceId,
        },
      });

      return mapPrismaInventory(updated);
    });
  }

  /**
   * Reserves or releases stock atomically for open orders/carts.
   * Ensures (quantity - reserved) never drops below zero.
   */
  async adjustReserved(
    variantId: ID,
    delta: number,
    reason: string = "STOCK_RESERVATION",
    actorId?: string,
    referenceId?: string
  ): Promise<Inventory> {
    return prisma.$transaction(async (tx) => {
      let existing = await tx.inventory.findUnique({ where: { variantId } });
      if (!existing) {
        existing = await tx.inventory.create({
          data: { variantId, quantity: 0, reserved: 0 },
        });
      }

      const newReserved = existing.reserved + delta;
      if (newReserved < 0) {
        throw new Error(`Cannot release more reserved stock than currently reserved (${existing.reserved}).`);
      }

      if (existing.quantity - newReserved < 0) {
        throw new Error(`Insufficient available stock for reservation. Available: ${existing.quantity - existing.reserved}, requested: ${delta}`);
      }

      const updated = await tx.inventory.update({
        where: { variantId },
        data: { reserved: newReserved },
      });

      await tx.inventoryLog.create({
        data: {
          inventoryId: updated.id,
          variantId: updated.variantId,
          quantityDelta: 0,
          reservedDelta: delta,
          quantityAfter: updated.quantity,
          reservedAfter: updated.reserved,
          reason,
          actorId,
          referenceId,
        },
      });

      return mapPrismaInventory(updated);
    });
  }
}
