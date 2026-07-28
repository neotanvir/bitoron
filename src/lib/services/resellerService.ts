import { prisma } from "@/lib/db/prisma";
import type { ID, Reseller, Wallet, Withdrawal, WithdrawalMethod } from "@/lib/database";
import {
  PrismaCommissionRepository,
  PrismaResellerRepository,
  PrismaWalletRepository,
  PrismaWithdrawalRepository,
} from "@/lib/repositories/prisma";

export class ResellerService {
  private resellerRepo = new PrismaResellerRepository();
  private commissionRepo = new PrismaCommissionRepository();
  private walletRepo = new PrismaWalletRepository();
  private withdrawalRepo = new PrismaWithdrawalRepository();

  async getResellerByUserId(userId: ID): Promise<Reseller | null> {
    return this.resellerRepo.findByUser(userId);
  }

  async getResellerBySlug(slug: string): Promise<Reseller | null> {
    return this.resellerRepo.findByStoreSlug(slug);
  }

  async getResellerWallet(resellerId: ID): Promise<Wallet | null> {
    return this.walletRepo.findByReseller(resellerId);
  }

  async getWalletTransactions(walletId: ID, page = 1, pageSize = 20) {
    return this.walletRepo.listTransactions(walletId, { page, pageSize });
  }

  /**
   * Commission Clearance & Atomic Wallet Credit:
   * Called when an order reaches DELIVERED status and the return window closes.
   * Decrements pendingBalance, increments withdrawable balance, and creates an immutable ledger entry.
   */
  async approveCommissionAndCreditWallet(commissionId: ID): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const commission = await tx.commission.findUniqueOrThrow({ where: { id: commissionId } });
      if (commission.status === "APPROVED" || commission.status === "PAID") {
        return; // Idempotent check
      }

      const wallet = await tx.wallet.findUniqueOrThrow({ where: { resellerId: commission.resellerId } });
      const amount = Number(commission.amount);

      // 1. Update Commission status
      await tx.commission.update({
        where: { id: commissionId },
        data: { status: "APPROVED", approvedAt: new Date() },
      });

      // 2. Clear Pending Balance & Credit Withdrawable Balance
      const newPending = Math.max(0, Number(wallet.pendingBalance) - amount);
      const newBalance = Number(wallet.balance) + amount;

      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          pendingBalance: newPending,
          balance: newBalance,
        },
      });

      // 3. Record Immutable Double-Entry Wallet Ledger Entry
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "CREDIT",
          reason: "COMMISSION",
          amount,
          balanceAfter: newBalance,
          referenceId: commission.orderId,
          description: `Commission cleared for Order ID: ${commission.orderId}`,
        },
      });
    });
  }

  /**
   * Payout Request & Atomic Wallet Debit:
   * Deducts withdrawable wallet balance immediately upon payout request to prevent double-cashouts.
   */
  async requestWithdrawal(
    resellerId: ID,
    amount: number,
    method: WithdrawalMethod,
    destination: Record<string, unknown>,
    note?: string
  ): Promise<Withdrawal> {
    if (amount <= 0) {
      throw new Error("Withdrawal amount must be greater than zero.");
    }

    return prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { resellerId } });
      const currentBalance = Number(wallet.balance);

      if (currentBalance < amount) {
        throw new Error(`Insufficient withdrawable balance (Current: ৳${currentBalance}, requested: ৳${amount}).`);
      }

      // 1. Deduct withdrawable balance immediately
      const newBalance = currentBalance - amount;
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: newBalance },
      });

      // 2. Create Withdrawal record
      const withdrawal = await tx.withdrawal.create({
        data: {
          resellerId,
          walletId: wallet.id,
          amount,
          status: "REQUESTED",
          method,
          destination: JSON.parse(JSON.stringify(destination)),
          note,
        },
      });

      // 3. Create Immutable Ledger Debit Entry
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "DEBIT",
          reason: "WITHDRAWAL",
          amount,
          balanceAfter: newBalance,
          referenceId: withdrawal.id,
          description: `Payout withdrawal request #${withdrawal.id.slice(-6)}`,
        },
      });

      return {
        id: withdrawal.id,
        resellerId: withdrawal.resellerId,
        walletId: withdrawal.walletId,
        amount: Number(withdrawal.amount),
        status: withdrawal.status as "REQUESTED" | "PROCESSING" | "COMPLETED" | "REJECTED",
        method: withdrawal.method as WithdrawalMethod,
        destination: (withdrawal.destination as Record<string, unknown>) || {},
        requestedAt: withdrawal.requestedAt,
        processedAt: withdrawal.processedAt,
        note: withdrawal.note,
        createdAt: withdrawal.createdAt,
        updatedAt: withdrawal.updatedAt,
      };
    });
  }

  /**
   * Payout Rejection & Atomic Refund:
   * If an admin rejects a cashout request, refunds the debited amount back to the reseller's wallet balance.
   */
  async rejectWithdrawalAndRefund(withdrawalId: ID, reasonText?: string): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const withdrawal = await tx.withdrawal.findUniqueOrThrow({ where: { id: withdrawalId } });
      if (withdrawal.status !== "REQUESTED" && withdrawal.status !== "PROCESSING") {
        throw new Error(`Cannot reject withdrawal with status '${withdrawal.status}'.`);
      }

      const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: withdrawal.walletId } });
      const amount = Number(withdrawal.amount);

      // 1. Update Withdrawal status to REJECTED
      await tx.withdrawal.update({
        where: { id: withdrawalId },
        data: {
          status: "REJECTED",
          processedAt: new Date(),
          note: reasonText ? `${withdrawal.note || ""} [Rejection Reason: ${reasonText}]` : withdrawal.note,
        },
      });

      // 2. Refund balance back to wallet
      const newBalance = Number(wallet.balance) + amount;
      await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: newBalance },
      });

      // 3. Create Immutable Ledger Refund Credit Entry
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "CREDIT",
          reason: "REFUND",
          amount,
          balanceAfter: newBalance,
          referenceId: withdrawal.id,
          description: `Refund for rejected withdrawal #${withdrawal.id.slice(-6)}`,
        },
      });
    });
  }
}

export const resellerService = new ResellerService();
