import { PrismaWithdrawalRepository } from "@/lib/finance/PrismaWithdrawalRepository";
import { WalletService } from "@/lib/finance/WalletService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { NotificationService } from "@/lib/services/NotificationService";
import type { WithdrawalRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

function isLiveDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export class WithdrawalService {
  private repo = new PrismaWithdrawalRepository();

  /**
   * Reseller submits a withdrawal request.
   * Validates available balance & minimum threshold before creation.
   */
  public async requestWithdrawal(params: {
    userId: string;
    amount: number;
    paymentMethod: string;
    accountNumber: string;
    remarks?: string;
  }) {
    const { userId, amount, paymentMethod, accountNumber, remarks } = params;

    const availableBalance = WalletService.getAvailableBalance(userId);
    if (availableBalance < amount) {
      throw new Error(
        `Insufficient available balance (BDT ${availableBalance}) for withdrawal request of BDT ${amount}`,
      );
    }

    if (isLiveDbConfigured()) {
      const wallet = await prisma.wallet.findUnique({ where: { userId } });
      if (!wallet) {
        throw new Error(`Wallet not found for user '${userId}'`);
      }

      const request = await this.repo.createRequest({
        walletId: wallet.id,
        userId,
        amount,
        paymentMethod,
        accountNumber,
        remarks,
      });

      AuditLogService.logAction({
        actorId: userId,
        action: "WITHDRAWAL_REQUESTED",
        targetType: "WithdrawalRequest",
        targetId: request.id,
        remarks: `Requested BDT ${amount} via ${paymentMethod} (${accountNumber})`,
      });

      return request;
    }

    return WalletService.withdrawal(params);
  }

  /**
   * Admin approves, processes, or rejects withdrawal inside an atomic $transaction.
   */
  public async processWithdrawal(params: {
    requestId: string;
    status: WithdrawalRequestStatus;
    processedBy: string;
    remarks?: string;
  }) {
    const { requestId, status, processedBy, remarks } = params;

    if (isLiveDbConfigured()) {
      const result = await this.repo.processPayoutTransaction({
        requestId,
        status,
        processedBy,
        remarks,
      });

      AuditLogService.logAction({
        actorId: processedBy,
        action: `WITHDRAWAL_${status.toUpperCase()}`,
        targetType: "WithdrawalRequest",
        targetId: requestId,
        remarks: remarks ?? `Withdrawal status updated to ${status}`,
      });

      if (status === "Paid") {
        const req = await this.repo.findById(requestId);
        if (req?.wallet) {
          NotificationService.sendNotification({
            userId: req.wallet.userId,
            type: "WITHDRAWAL_PAID",
            title: "Withdrawal Paid",
            body: `Your withdrawal of BDT ${req.amount} has been paid successfully via ${req.paymentMethod}.`,
            data: { requestId, amount: Number(req.amount) },
          });
        }
      }

      return result;
    }

    const mappedStatus = status === "Approved" ? "Approved" : status === "Rejected" ? "Rejected" : "Paid";
    return WalletService.processWithdrawalRequest(requestId, mappedStatus, {
      processedBy,
      remarks,
    });
  }

  public async getWithdrawalRequests(filters?: {
    walletId?: string;
    status?: WithdrawalRequestStatus;
    limit?: number;
    offset?: number;
  }) {
    if (isLiveDbConfigured()) {
      return this.repo.listRequests(filters);
    }
    return { total: 0, requests: [] };
  }
}

export const withdrawalService = new WithdrawalService();
