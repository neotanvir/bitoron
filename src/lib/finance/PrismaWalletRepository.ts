import "server-only";
import { prisma } from "@/lib/prisma";
import type { WalletTransactionType } from "@prisma/client";

export interface AppendLedgerEntryInput {
  userId: string;
  orderId?: string | null;
  type: WalletTransactionType;
  amount: number;
  reference?: string | null;
  referenceId?: string | null;
  remarks?: string | null;
  description?: string | null;
  createdBy?: string | null;
}

export class PrismaWalletRepository {
  /**
   * Append-only ledger transaction writer. Never modifies or deletes past records.
   */
  public async appendLedgerEntry(input: AppendLedgerEntryInput) {
    const {
      userId,
      orderId,
      type,
      amount,
      reference,
      referenceId,
      remarks,
      description,
      createdBy,
    } = input;

    return prisma.$transaction(async (tx) => {
      // Find or create wallet for user
      let wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet) {
        wallet = await tx.wallet.create({
          data: {
            userId,
            totalBalance: 0,
            heldBalance: 0,
            availableBalance: 0,
            outstandingDue: 0,
          },
        });
      }

      const balanceBefore = Number(wallet.totalBalance);
      const balanceAfter = balanceBefore + (type === "withdrawal" || type === "delivery_deduction" ? -amount : amount);

      const entry = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          orderId: orderId ?? null,
          type,
          amount,
          balanceBefore,
          balanceAfter,
          reference: reference ?? null,
          referenceId: referenceId ?? null,
          remarks: remarks ?? null,
          description: description ?? null,
          createdBy: createdBy ?? null,
        },
      });

      return entry;
    });
  }

  public async getWalletByUserId(userId: string) {
    return prisma.wallet.findUnique({
      where: { userId },
      include: {
        transactions: { orderBy: { createdAt: "desc" }, take: 100 },
        depositRequests: { orderBy: { createdAt: "desc" }, take: 20 },
        withdrawalRequests: { orderBy: { createdAt: "desc" }, take: 20 },
      },
    });
  }

  public async listLedgerEntries(userId: string, limit = 100, offset = 0) {
    const wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) return { total: 0, entries: [] };

    const [total, entries] = await Promise.all([
      prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
      prisma.walletTransaction.findMany({
        where: { walletId: wallet.id },
        take: limit,
        skip: offset,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return { total, entries };
  }
}
