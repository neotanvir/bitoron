import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export interface WalletProjection {
  totalBalance: number;
  heldBalance: number;
  availableBalance: number;
  outstandingDue: number;
  currency: string;
}

export class WalletProjectionService {
  /**
   * Reconstructs wallet balance projection purely from immutable ledger entries.
   * Can accept a Prisma transaction client for execution inside atomic boundaries.
   */
  public async getProjectedBalance(
    userId: string,
    dbClient: Prisma.TransactionClient | typeof prisma = prisma,
  ): Promise<WalletProjection> {
    const wallet = await dbClient.wallet.findUnique({
      where: { userId },
      include: {
        transactions: true,
        withdrawalRequests: { where: { status: "Pending" } },
      },
    });

    if (!wallet) {
      return {
        totalBalance: 0,
        heldBalance: 0,
        availableBalance: 0,
        outstandingDue: 0,
        currency: "BDT",
      };
    }

    let totalBalance = 0;
    let heldBalance = 0;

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
        case "delivery_cost_deduction":
          totalBalance -= amount;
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
    };
  }
}

export const walletProjectionService = new WalletProjectionService();
