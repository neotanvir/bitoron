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
   *
   * Pass `tx` when this write must be atomic with other changes in the same
   * request (e.g. an order status update) — without it, this opens its own
   * transaction, which is fine for standalone callers but would NOT be
   * atomic with a caller's own `prisma.$transaction` block.
   */
  public async appendLedgerEntry(
    input: AppendLedgerEntryInput,
    tx?: import("@prisma/client").Prisma.TransactionClient,
  ) {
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

    const run = async (client: import("@prisma/client").Prisma.TransactionClient) => {
      // Find or create wallet for user
      let wallet = await client.wallet.findUnique({ where: { userId } });
      if (!wallet) {
        wallet = await client.wallet.create({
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

      const entry = await client.walletTransaction.create({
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
    };

    if (tx) return run(tx);
    return prisma.$transaction(run);
  }

  /**
   * Looks up the most recent ledger entry of a given type for an order —
   * used as a defensive existence check before appending a once-per-order
   * entry (e.g. `reseller_profit`), on top of the `@@unique([orderId, type])`
   * DB constraint that makes a genuine duplicate insert fail outright.
   */
  public async findLedgerEntryByOrderAndType(
    orderId: string,
    type: WalletTransactionType,
    tx?: import("@prisma/client").Prisma.TransactionClient,
  ) {
    const client = tx ?? prisma;
    return client.walletTransaction.findFirst({
      where: { orderId, type },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Transitions a PENDING `reseller_profit` entry to COMPLETED (released to
   * available balance) or REVERSED (order was cancelled/returned before
   * release — no money ever became spendable, so no clawback needed).
   * Idempotent: calling with the entry's current status is a no-op.
   */
  public async transitionProfitEntryStatus(
    orderId: string,
    targetStatus: "COMPLETED" | "REVERSED",
    tx?: import("@prisma/client").Prisma.TransactionClient,
  ) {
    const client = tx ?? prisma;
    const existing = await client.walletTransaction.findFirst({
      where: { orderId, type: "reseller_profit" },
      orderBy: { createdAt: "desc" },
    });

    if (!existing) {
      throw new Error(`No reseller_profit ledger entry found for order '${orderId}'`);
    }

    if (existing.status === targetStatus) {
      return existing;
    }

    if (existing.status !== "PENDING") {
      throw new Error(
        `Reseller profit entry for order '${orderId}' has status '${existing.status}', expected 'PENDING'`,
      );
    }

    return client.walletTransaction.update({
      where: { id: existing.id },
      data: { status: targetStatus },
    });
  }

  /**
   * Transition existing HELD ledger transaction to CONSUMED or RELEASED without creating duplicate hold records.
   *
   * BTR-025: returns null when no hold entry exists — absence is an expected
   * state (e.g. the deposit was verified via an offline payment proof
   * instead of a wallet hold), distinct from a genuine transition failure,
   * which still throws. Callers no longer need blanket try/catch blocks
   * that silently swallowed real errors along with the benign case.
   */
  public async transitionLedgerHoldStatus(
    orderId: string,
    targetStatus: "CONSUMED" | "RELEASED",
    tx?: import("@prisma/client").Prisma.TransactionClient
  ): Promise<import("@prisma/client").WalletTransaction | null> {
    const client = tx ?? prisma;
    const existingHold = await client.walletTransaction.findFirst({
      where: { orderId, type: "hold" },
      orderBy: { createdAt: "desc" },
    });

    if (!existingHold) {
      return null;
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
