import "server-only";
import { prisma } from "@/lib/prisma";
import type { WalletTransactionType, WalletTransactionStatus } from "@prisma/client";

export interface AppendLedgerEntryInput {
  userId: string;
  orderId?: string | null;
  type: WalletTransactionType;
  status?: WalletTransactionStatus;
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
      status = "COMPLETED",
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
          status,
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

  /**
   * Transition existing HELD ledger transaction to CONSUMED or RELEASED without creating duplicate hold records.
   */
  public async transitionLedgerHoldStatus(
    orderId: string,
    targetStatus: "CONSUMED" | "RELEASED",
    tx?: import("@prisma/client").Prisma.TransactionClient
  ) {
    const client = tx ?? prisma;
    const existingHold = await client.walletTransaction.findFirst({
      where: { orderId, type: "hold" },
      orderBy: { createdAt: "desc" },
    });

    if (!existingHold) {
      throw new Error(`Security hold transition failed: No hold ledger transaction found for order '${orderId}'`);
    }

    if (existingHold.status === targetStatus) {
      return existingHold;
    }

    if (existingHold.status !== "HELD") {
      throw new Error(
        `Security hold transition failed: Order '${orderId}' deposit transaction status is '${existingHold.status}', expected 'HELD'`,
      );
    }

    return client.walletTransaction.update({
      where: { id: existingHold.id },
      data: { status: targetStatus },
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
