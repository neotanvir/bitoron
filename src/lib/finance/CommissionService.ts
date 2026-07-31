import { PrismaCommissionRepository } from "./PrismaCommissionRepository";
import type { CommissionStatus } from "@prisma/client";

export type ResellerTier = "STARTER" | "PRO" | "VIP";

export const TIER_PLATFORM_FEE_RATES: Record<ResellerTier, number> = {
  STARTER: 0.05, // 5.0%
  PRO: 0.035,   // 3.5%
  VIP: 0.02,    // 2.0%
};

function isLiveDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export class CommissionService {
  private repo = new PrismaCommissionRepository();

  /**
   * Pure domain calculation for commission breakdown.
   */
  public calculateCommission(
    sellingPrice: number,
    wholesaleCost: number,
    tier: ResellerTier = "STARTER",
  ) {
    const grossProfit = Math.max(0, sellingPrice - wholesaleCost);
    const feeRate = TIER_PLATFORM_FEE_RATES[tier] ?? TIER_PLATFORM_FEE_RATES.STARTER;
    const platformFee = Math.round(grossProfit * feeRate * 100) / 100;
    const netCommission = Math.max(0, grossProfit - platformFee);

    return { grossProfit, platformFee, netCommission };
  }

  /**
   * Creates an immutable commission record linked to an order placement.
   */
  public async createCommissionRecord(params: {
    orderId: string;
    orderItemId?: string;
    resellerId: string;
    sellingPrice: number;
    wholesaleCost: number;
    tier?: ResellerTier;
    holdDays?: number;
  }) {
    const { orderId, orderItemId, resellerId, sellingPrice, wholesaleCost, tier = "STARTER", holdDays = 3 } = params;

    const { grossProfit, platformFee, netCommission } = this.calculateCommission(
      sellingPrice,
      wholesaleCost,
      tier,
    );

    const holdUntil = new Date(Date.now() + holdDays * 24 * 60 * 60 * 1000);

    if (isLiveDbConfigured()) {
      return this.repo.createCommissionRecord({
        orderId,
        orderItemId,
        resellerId,
        grossProfit,
        platformFee,
        netCommission,
        holdUntil,
      });
    }

    return {
      id: `com_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      orderItemId: orderItemId ?? null,
      resellerId,
      grossProfit,
      platformFee,
      netCommission,
      status: "CREATED" as CommissionStatus,
      holdUntil,
      releasedAt: null,
      reversedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  /**
   * Transitions commission status to HELD_SETTLEMENT upon delivery.
   */
  public async holdCommission(commissionId: string) {
    if (isLiveDbConfigured()) {
      return this.repo.updateStatus(commissionId, "HELD_SETTLEMENT");
    }
    return null;
  }

  /**
   * Releases held commission after the 3-day return inspection window.
   */
  public async releaseCommission(commissionId: string) {
    const releasedAt = new Date();
    if (isLiveDbConfigured()) {
      return this.repo.updateStatus(commissionId, "RELEASED", { releasedAt });
    }
    return null;
  }

  /**
   * Reverses commission in the event of an approved customer return.
   */
  public async reverseCommission(commissionId: string) {
    const reversedAt = new Date();
    if (isLiveDbConfigured()) {
      return this.repo.updateStatus(commissionId, "REVERSED", { reversedAt });
    }
    return null;
  }

  /**
   * Lists all commissions for a reseller.
   */
  public async getResellerCommissions(
    resellerId: string,
    filters?: { status?: CommissionStatus; limit?: number; offset?: number },
  ) {
    if (isLiveDbConfigured()) {
      return this.repo.listByReseller(resellerId, filters);
    }
    return { total: 0, records: [] };
  }
}

export const commissionService = new CommissionService();
