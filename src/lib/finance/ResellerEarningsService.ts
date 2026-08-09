import "server-only";
import { prisma } from "@/lib/prisma";
import { PrismaWalletRepository } from "./PrismaWalletRepository";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { getResellerProfitClearanceDays } from "@/lib/reseller/profitSettings";

const walletRepository = new PrismaWalletRepository();

export interface ReleaseMaturedProfitResult {
  releasedCount: number;
  totalAmount: number;
  entries: Array<{ orderId: string | null; userId: string; amount: number }>;
}

export class ResellerEarningsService {
  /**
   * Releases every PENDING `reseller_profit` ledger entry whose clearance
   * window (SystemSetting `reseller_profit_clearance_days`, default 7) has
   * elapsed since it was accrued at delivery — moving it from "pending" to
   * real, withdrawable available balance. Manual/admin-triggered for MVP;
   * a scheduled job can call this same function later without any change
   * to the release logic itself.
   *
   * Each entry is released in its own small transaction (status transition
   * is idempotent — `transitionProfitEntryStatus` no-ops if already
   * COMPLETED) so one bad row can't block the rest of the batch. Audit
   * logging happens after each transaction commits, matching the
   * eventually-consistent pattern already used everywhere else in this
   * codebase (e.g. `orderService.updateOrderStatus`).
   */
  public static async releaseMaturedProfit(options: {
    releasedBy: string;
  }): Promise<ReleaseMaturedProfitResult> {
    const clearanceDays = await getResellerProfitClearanceDays();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - clearanceDays);

    const matured = await prisma.walletTransaction.findMany({
      where: {
        type: "reseller_profit",
        status: "PENDING",
        createdAt: { lte: cutoff },
      },
      include: { wallet: { select: { userId: true } } },
      orderBy: { createdAt: "asc" },
    });

    const entries: ReleaseMaturedProfitResult["entries"] = [];

    for (const entry of matured) {
      if (!entry.orderId) continue;

      await prisma.$transaction(async (tx) => {
        await walletRepository.transitionProfitEntryStatus(entry.orderId!, "COMPLETED", tx);
      });

      await AuditLogService.logAction({
        actorId: options.releasedBy,
        action: "RESELLER_PROFIT_RELEASED",
        targetType: "WalletTransaction",
        targetId: entry.id,
        remarks: `Released BDT ${Number(entry.amount)} pending profit for order ${entry.orderId} (accrued ${entry.createdAt.toISOString()}, clearance ${clearanceDays}d)`,
      });

      entries.push({ orderId: entry.orderId, userId: entry.wallet.userId, amount: Number(entry.amount) });
    }

    return {
      releasedCount: entries.length,
      totalAmount: entries.reduce((sum, e) => sum + e.amount, 0),
      entries,
    };
  }

  /**
   * Reverses a PENDING `reseller_profit` entry — used when an order is
   * cancelled or returned before its profit was released, so it never
   * became spendable and no clawback from a completed withdrawal is
   * needed. Not wired to any order-status transition yet: the current
   * OrderStatus state machine has no transition representing a
   * post-delivery return (DELIVERED's only next state is CLOSED) — this
   * exists as a ready service-layer capability for whenever that's added,
   * or for direct admin use in the meantime.
   */
  public static async reverseAccruedProfit(
    orderId: string,
    reversedBy: string,
    reason?: string,
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await walletRepository.transitionProfitEntryStatus(orderId, "REVERSED", tx);
    });

    await AuditLogService.logAction({
      actorId: reversedBy,
      action: "RESELLER_PROFIT_REVERSED",
      targetType: "Order",
      targetId: orderId,
      remarks: reason ?? `Reversed pending reseller profit for order ${orderId}`,
    });
  }
}
