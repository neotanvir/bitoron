import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export interface WalletProjection {
  totalBalance: number;
  heldBalance: number;
  availableBalance: number;
  outstandingDue: number;
  currency: string;
  /** Reseller profit accrued on delivered orders but still inside its clearance window — real, but not yet spendable/withdrawable. Never counted in availableBalance. */
  pendingProfit: number;
  /** Reseller profit currently locked in an active early settlement request awaiting admin review. */
  requestedPendingProfit: number;
  /** Reseller profit inside clearance window that is not locked in any early settlement request and can be requested for early withdrawal. */
  withdrawablePendingProfit: number;
  /** Total reseller profit ever accrued (PENDING + COMPLETED, excluding REVERSED) — monotonically increasing, unaffected by later withdrawals. A "how much have I earned, ever" figure, distinct from totalBalance. */
  lifetimeEarnings: number;
}

export class WalletProjectionService {
  /**
   * Reconstructs wallet balance projection purely from immutable ledger entries.
   * Can accept a Prisma transaction client for execution inside atomic boundaries.
   */
  public async getProjectedBalance(
    userId: string,
    dbClient: Prisma.TransactionClient | typeof prisma = prisma,
    /**
     * When approving a specific withdrawal request, its own Pending row is
     * still in the ledger at the moment of the balance check — excluding it
     * here avoids reserving its amount against itself (which previously
     * made even an exact-balance withdrawal fail its own approval check).
     * Every other caller (display, new-withdrawal checks, other requests'
     * approve/reject) leaves this unset and keeps reserving all Pending
     * requests, unchanged.
     */
    excludeWithdrawalRequestId?: string,
  ): Promise<WalletProjection> {
    const wallet = await dbClient.wallet.findUnique({
      where: { userId },
      include: {
        transactions: true,
        withdrawalRequests: {
          where: excludeWithdrawalRequestId
            ? { status: "Pending", id: { not: excludeWithdrawalRequestId } }
            : { status: "Pending" },
        },
      },
    });

    if (!wallet) {
      return {
        totalBalance: 0,
        heldBalance: 0,
        availableBalance: 0,
        outstandingDue: 0,
        currency: "BDT",
        pendingProfit: 0,
        requestedPendingProfit: 0,
        withdrawablePendingProfit: 0,
        lifetimeEarnings: 0,
      };
    }

    let totalBalance = 0;
    let heldBalance = 0;
    let pendingProfit = 0;
    let requestedPendingProfit = 0;
    let withdrawablePendingProfit = 0;
    let lifetimeEarnings = 0;

    for (const tx of wallet.transactions) {
      const amount = Number(tx.amount);
      const status = tx.status ?? "COMPLETED";

      switch (tx.type) {
        case "deposit":
        case "release":
        case "refund":
        case "deposit_refund":
          totalBalance += amount;
          break;
        case "hold":
          if (status === "HELD") {
            heldBalance += amount;
          } else if (status === "CONSUMED") {
            totalBalance -= amount;
          }
          break;
        case "withdrawal":
        case "delivery_deduction":
          totalBalance -= amount;
          break;
        case "reseller_profit":
          // PENDING: accrued but still inside its clearance window — real
          // earnings, but never spendable until released. COMPLETED: released,
          // now real balance. REVERSED: order was cancelled/returned before
          // release — contributes nothing, as if it never happened.
          if (status === "PENDING") {
            pendingProfit += amount;
            lifetimeEarnings += amount;
            if (tx.withdrawalRequestId) {
              requestedPendingProfit += amount;
            } else {
              withdrawablePendingProfit += amount;
            }
          } else if (status === "COMPLETED") {
            totalBalance += amount;
            lifetimeEarnings += amount;
          }
          break;
      }
    }

    const pendingWithdrawalAmount = wallet.withdrawalRequests.reduce(
      (sum, req) => sum + Number(req.amount),
      0,
    );

    const availableBalance = Math.max(0, totalBalance - heldBalance - pendingWithdrawalAmount);

    return {
      totalBalance,
      heldBalance,
      availableBalance,
      outstandingDue: Number(wallet.outstandingDue),
      currency: wallet.currency,
      pendingProfit,
      requestedPendingProfit,
      withdrawablePendingProfit,
      lifetimeEarnings,
    };
  }
}

export const walletProjectionService = new WalletProjectionService();
