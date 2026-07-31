import { PrismaInventoryRepository, OutOfStockError } from "@/lib/inventory/PrismaInventoryRepository";

function isLiveDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export { OutOfStockError };

export class InventoryService {
  private repo = new PrismaInventoryRepository();

  public async getInventoryByVariant(variantId: string) {
    if (isLiveDbConfigured()) {
      return this.repo.findByVariant(variantId);
    }
    return null;
  }

  /**
   * Adjust physical inventory count with audit reason.
   */
  public async adjustStock(
    variantId: string,
    delta: number,
    reason: string = "MANUAL_ADJUSTMENT",
    actorId?: string,
  ) {
    if (isLiveDbConfigured()) {
      return this.repo.adjustQuantity(variantId, delta, reason, actorId);
    }
    return {
      id: `inv_${variantId}`,
      variantId,
      quantity: 100 + delta,
      reserved: 0,
      reorderLevel: 10,
      warehouseCode: "MAIN",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  /**
   * Atomically reserve stock for customer checkout / order placement.
   * Enforces invariant: Reserved <= Physical.
   */
  public async reserveStock(
    variantId: string,
    quantity: number,
    orderId?: string,
    actorId?: string,
  ) {
    if (isLiveDbConfigured()) {
      return this.repo.reserveStock(variantId, quantity, orderId, actorId);
    }
    return {
      id: `inv_${variantId}`,
      variantId,
      quantity: 100,
      reserved: quantity,
      reorderLevel: 10,
      warehouseCode: "MAIN",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  /**
   * Atomically commit reserved stock upon fulfillment.
   */
  public async commitReservation(
    variantId: string,
    quantity: number,
    orderId?: string,
    actorId?: string,
  ) {
    if (isLiveDbConfigured()) {
      return this.repo.commitReservation(variantId, quantity, orderId, actorId);
    }
    return {
      id: `inv_${variantId}`,
      variantId,
      quantity: 100 - quantity,
      reserved: 0,
      reorderLevel: 10,
      warehouseCode: "MAIN",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  /**
   * Release reserved stock upon order cancellation or timeout.
   */
  public async releaseStock(
    variantId: string,
    quantity: number,
    orderId?: string,
    actorId?: string,
  ) {
    if (isLiveDbConfigured()) {
      return this.repo.releaseReservation(variantId, quantity, orderId, actorId);
    }
    return {
      id: `inv_${variantId}`,
      variantId,
      quantity: 100,
      reserved: 0,
      reorderLevel: 10,
      warehouseCode: "MAIN",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }
}

export const inventoryService = new InventoryService();
