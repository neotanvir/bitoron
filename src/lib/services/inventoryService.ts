import { PrismaInventoryRepository } from "@/lib/repositories/prisma";
import type { ID, Inventory } from "@/lib/database";

export class InventoryService {
  private repo = new PrismaInventoryRepository();

  async getInventoryByVariant(variantId: ID): Promise<Inventory | null> {
    return this.repo.findByVariant(variantId);
  }

  /** Adjust physical inventory count with audit reason */
  async adjustStock(
    variantId: ID,
    delta: number,
    reason: string = "MANUAL_ADJUSTMENT",
    actorId?: string
  ): Promise<Inventory> {
    return this.repo.adjustQuantity(variantId, delta, reason, actorId);
  }

  /** Reserve stock for open customer checkout / order placement */
  async reserveStock(
    variantId: ID,
    quantity: number,
    orderId?: string
  ): Promise<Inventory> {
    return this.repo.adjustReserved(variantId, quantity, "ORDER_RESERVATION", undefined, orderId);
  }

  /** Release reserved stock upon order cancellation or timeout */
  async releaseStock(
    variantId: ID,
    quantity: number,
    orderId?: string
  ): Promise<Inventory> {
    return this.repo.adjustReserved(variantId, -quantity, "ORDER_CANCELLED_RELEASE", undefined, orderId);
  }
}

export const inventoryService = new InventoryService();
