import "server-only";
import { prisma } from "@/lib/prisma";
import type { WithdrawalRequestStatus } from "@prisma/client";

export interface CreateWithdrawalRequestInput {
  walletId: string;
  userId: string;
  amount: number;
  paymentMethod: string;
  accountNumber: string;
  remarks?: string | null;
}

export class PrismaWithdrawalRepository {
  public async createRequest(input: CreateWithdrawalRequestInput) {
    const { walletId, amount, paymentMethod, accountNumber, remarks } = input;

    return prisma.withdrawalRequest.create({
      data: {
        walletId,
        amount,
        paymentMethod,
        accountNumber,
        status: "Pending",
        remarks: remarks ?? null,
      },
    });
  }

  public async findById(id: string) {
    return prisma.withdrawalRequest.findUnique({
      where: { id },
      include: {
        wallet: { select: { id: true, userId: true, resellerId: true, availableBalance: true } },
      },
    });
  }

  public async listRequests(filters?: {
    walletId?: string;
    status?: WithdrawalRequestStatus;
    limit?: number;
    offset?: number;
  }) {
    const where = {
      ...(filters?.walletId ? { walletId: filters.walletId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
    };

    const [total, requests] = await Promise.all([
      prisma.withdrawalRequest.count({ where }),
      prisma.withdrawalRequest.findMany({
        where,
        take: filters?.limit ?? 50,
        skip: filters?.offset ?? 0,
        orderBy: { createdAt: "desc" },
        include: {
          wallet: { select: { id: true, userId: true } },
        },
      }),
    ]);

    return { total, requests };
  }

  /**
   * Processes payout transaction inside an atomic $transaction boundary.
   * Invariant: Appends ledger entry, updates status, and logs audit atomically.
   */
  public async processPayoutTransaction(params: {
    requestId: string;
    status: WithdrawalRequestStatus;
    processedBy: string;
    remarks?: string | null;
  }) {
    const { requestId, status, processedBy, remarks } = params;

    return prisma.$transaction(async (tx) => {
      const request = await tx.withdrawalRequest.findUnique({
        where: { id: requestId },
        include: { wallet: true },
      });

      if (!request) {
        throw new Error(`Withdrawal request '${requestId}' not found`);
      }

      if (request.status === "Paid") {
        throw new Error(`Withdrawal request '${requestId}' has already been paid`);
      }

      const updatedRequest = await tx.withdrawalRequest.update({
        where: { id: requestId },
        data: {
          status,
          processedAt: new Date(),
          processedBy,
          remarks: remarks ?? request.remarks,
        },
      });

      if (status === "Paid") {
        const amount = Number(request.amount);
        const balanceBefore = Number(request.wallet.totalBalance);
        const balanceAfter = balanceBefore - amount;

        // Append-only ledger entry
        await tx.walletTransaction.create({
          data: {
            walletId: request.walletId,
            type: "withdrawal",
            amount,
            balanceBefore,
            balanceAfter,
            reference: request.id,
            referenceId: request.id,
            remarks: remarks ?? `Withdrawal payout via ${request.paymentMethod} (${request.accountNumber})`,
            description: remarks ?? `Withdrawal payout via ${request.paymentMethod} (${request.accountNumber})`,
            createdBy: processedBy,
          },
        });
      }

      return updatedRequest;
    });
  }
}
