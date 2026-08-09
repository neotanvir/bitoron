"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { ResellerEarningsService } from "@/lib/finance/ResellerEarningsService";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AdminWalletRow {
  walletId: string;
  resellerId: string | null;
  resellerName: string;
  resellerCode: string | null;
  resellerStatus: string;
  availableBalance: number;
  heldBalance: number;
  totalBalance: number;
  totalWithdrawn: number;
  /** Reseller profit accrued on delivered orders but still inside its clearance window — see ResellerEarningsService. */
  pendingProfit: number;
  currency: string;
}

export interface AdminWalletTransactionRow {
  id: string;
  walletId: string;
  resellerId: string | null;
  resellerName: string;
  type: string;
  status: string;
  amount: number;
  description: string | null;
  remarks: string | null;
  createdAt: string;
}

export interface AdminWithdrawalRow {
  id: string;
  walletId: string;
  resellerId: string | null;
  resellerName: string;
  resellerCode: string | null;
  amount: number;
  paymentMethod: string;
  accountNumber: string;
  status: string;
  remarks: string | null;
  requestedAt: string;
  processedAt: string | null;
}

// ---------------------------------------------------------------------------
// Wallet read actions
// ---------------------------------------------------------------------------

/**
 * Fetches all reseller wallets with real-time balance projection from the
 * immutable transaction ledger via WalletProjectionService.
 */
export async function getAdminWalletsAction(): Promise<{
  success: boolean;
  wallets: AdminWalletRow[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const dbWallets = await prisma.wallet.findMany({
      include: {
        reseller: {
          include: {
            user: {
              select: { name: true, email: true, phone: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const wallets: AdminWalletRow[] = [];

    for (const w of dbWallets) {
      // Use WalletProjectionService as the single source of truth
      const projection = await walletProjectionService.getProjectedBalance(w.userId);

      // Compute total withdrawn from paid withdrawal requests for this wallet
      const paidWithdrawals = await prisma.withdrawalRequest.aggregate({
        where: { walletId: w.id, status: "Paid" },
        _sum: { amount: true },
      });
      const totalWithdrawn = Number(paidWithdrawals._sum.amount ?? 0);

      const resellerName = w.reseller?.user?.name ?? w.reseller?.storeName ?? "Unknown";

      wallets.push({
        walletId: w.id,
        resellerId: w.resellerId,
        resellerName,
        resellerCode: w.reseller?.referralNumber ?? w.reseller?.referralCode ?? null,
        resellerStatus: w.reseller?.status ?? "UNKNOWN",
        availableBalance: projection.availableBalance,
        heldBalance: projection.heldBalance,
        totalBalance: projection.totalBalance,
        totalWithdrawn,
        pendingProfit: projection.pendingProfit,
        currency: w.currency,
      });
    }

    return { success: true, wallets };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch wallets.";
    return { success: false, wallets: [], error: message };
  }
}

/**
 * Fetches all wallet transactions from the immutable ledger.
 */
export async function getAdminWalletTransactionsAction(params?: {
  walletId?: string;
  resellerId?: string;
}): Promise<{
  success: boolean;
  transactions: AdminWalletTransactionRow[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const where: Record<string, unknown> = {};
    if (params?.walletId) where.walletId = params.walletId;

    const dbTxs = await prisma.walletTransaction.findMany({
      where,
      include: {
        wallet: {
          include: {
            reseller: {
              include: { user: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const transactions: AdminWalletTransactionRow[] = dbTxs.map((tx) => ({
      id: tx.id,
      walletId: tx.walletId,
      resellerId: tx.wallet.resellerId,
      resellerName: tx.wallet.reseller?.user?.name ?? tx.wallet.reseller?.storeName ?? "Unknown",
      type: tx.type,
      status: tx.status,
      amount: Number(tx.amount),
      description: tx.description,
      remarks: tx.remarks,
      createdAt: tx.createdAt.toISOString(),
    }));

    return { success: true, transactions };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch transactions.";
    return { success: false, transactions: [], error: message };
  }
}

// ---------------------------------------------------------------------------
// Withdrawal actions
// ---------------------------------------------------------------------------

/**
 * Fetches all withdrawal requests from Prisma with reseller details.
 */
export async function getAdminWithdrawalsAction(params?: {
  status?: string;
}): Promise<{
  success: boolean;
  withdrawals: AdminWithdrawalRow[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const where: Record<string, unknown> = {};
    if (params?.status && params.status !== "ALL") {
      where.status = params.status;
    }

    const dbWithdrawals = await prisma.withdrawalRequest.findMany({
      where,
      include: {
        wallet: {
          include: {
            reseller: {
              include: {
                user: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: { requestedAt: "desc" },
    });

    const withdrawals: AdminWithdrawalRow[] = dbWithdrawals.map((w) => ({
      id: w.id,
      walletId: w.walletId,
      resellerId: w.wallet.resellerId,
      resellerName: w.wallet.reseller?.user?.name ?? w.wallet.reseller?.storeName ?? "Unknown",
      resellerCode: w.wallet.reseller?.referralNumber ?? w.wallet.reseller?.referralCode ?? null,
      amount: Number(w.amount),
      paymentMethod: w.paymentMethod,
      accountNumber: w.accountNumber,
      status: w.status,
      remarks: w.remarks,
      requestedAt: w.requestedAt.toISOString(),
      processedAt: w.processedAt?.toISOString() ?? null,
    }));

    return { success: true, withdrawals };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch withdrawals.";
    return { success: false, withdrawals: [], error: message };
  }
}

/**
 * Approves a withdrawal request in Prisma inside an atomic transaction.
 * Updates the WithdrawalRequest status to Paid and appends a withdrawal
 * transaction to the immutable ledger.
 */
export async function approveWithdrawalAction(input: {
  withdrawalId: string;
  notes?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    await prisma.$transaction(async (tx) => {
      const withdrawal = await tx.withdrawalRequest.findUnique({
        where: { id: input.withdrawalId },
        include: { wallet: true },
      });

      if (!withdrawal) {
        throw new Error("Withdrawal request not found.");
      }

      // Guard against double approvals/concurrency
      if (withdrawal.status !== "Pending") {
        throw new Error(
          `Withdrawal request is already ${withdrawal.status} and cannot be approved.`,
        );
      }

      const amount = Number(withdrawal.amount);

      // Compute real-time available balance via ledger projection inside the transaction boundary
      const projection = await walletProjectionService.getProjectedBalance(
        withdrawal.wallet.userId,
        tx,
      );

      if (projection.availableBalance < amount) {
        throw new Error(
          `Insufficient available balance (৳${projection.availableBalance.toFixed(2)}) to approve payout of ৳${amount.toFixed(2)}.`,
        );
      }

      // Mark the withdrawal as Paid
      await tx.withdrawalRequest.update({
        where: { id: input.withdrawalId },
        data: {
          status: "Paid",
          processedAt: new Date(),
          processedBy: admin.id,
          remarks: input.notes ?? "Approved by admin",
        },
      });

      // Append an immutable withdrawal ledger entry
      await tx.walletTransaction.create({
        data: {
          walletId: withdrawal.walletId,
          type: "withdrawal",
          status: "COMPLETED",
          amount: withdrawal.amount,
          balanceBefore: projection.availableBalance,
          balanceAfter: Math.max(0, projection.availableBalance - amount),
          referenceId: withdrawal.id,
          remarks: input.notes ?? `Withdrawal payout via ${withdrawal.paymentMethod}`,
          description: `Withdrawal payout approved by admin (${withdrawal.paymentMethod})`,
          createdBy: admin.id,
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "WITHDRAWAL_APPROVED",
          entityType: "WithdrawalRequest",
          entityId: withdrawal.id,
          details: {
            remarks: input.notes ?? "Approved by admin",
            amount,
            paymentMethod: withdrawal.paymentMethod,
          },
        },
      });
    });

    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/wallets");
    revalidatePath("/reseller");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to approve withdrawal.";
    return { success: false, error: message };
  }
}

/**
 * Rejects a withdrawal request in Prisma inside an atomic transaction.
 */
export async function rejectWithdrawalAction(input: {
  withdrawalId: string;
  reason?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    await prisma.$transaction(async (tx) => {
      const withdrawal = await tx.withdrawalRequest.findUnique({
        where: { id: input.withdrawalId },
      });

      if (!withdrawal) {
        throw new Error("Withdrawal request not found.");
      }

      if (withdrawal.status !== "Pending") {
        throw new Error(
          `Withdrawal request is already ${withdrawal.status} and cannot be rejected.`,
        );
      }

      await tx.withdrawalRequest.update({
        where: { id: input.withdrawalId },
        data: {
          status: "Rejected",
          processedAt: new Date(),
          processedBy: admin.id,
          remarks: input.reason ?? "Rejected by admin",
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "WITHDRAWAL_REJECTED",
          entityType: "WithdrawalRequest",
          entityId: withdrawal.id,
          details: { remarks: input.reason ?? "Rejected by admin" },
        },
      });
    });

    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/wallets");
    revalidatePath("/reseller");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to reject withdrawal.";
    return { success: false, error: message };
  }
}

/**
 * Manually credits a reseller wallet (e.g. an off-platform top-up) by
 * appending a `deposit` entry to the immutable ledger — the same source of
 * truth WalletProjectionService reads from. Never mutates a stored balance
 * directly.
 */
export async function addWalletBalanceAction(input: {
  walletId: string;
  amount: number;
  remarks?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      return { success: false, error: "Amount must be greater than zero." };
    }

    await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { id: input.walletId } });
      if (!wallet) {
        throw new Error("Wallet not found.");
      }

      const projection = await walletProjectionService.getProjectedBalance(wallet.userId, tx);

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: "deposit",
          status: "COMPLETED",
          amount: input.amount,
          balanceBefore: projection.availableBalance,
          balanceAfter: projection.availableBalance + input.amount,
          remarks: input.remarks ?? "Manual balance credit by admin",
          description: input.remarks ?? "Manual balance credit by admin",
          createdBy: admin.id,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "WALLET_BALANCE_ADDED",
          entityType: "Wallet",
          entityId: wallet.id,
          details: { amount: input.amount, remarks: input.remarks ?? null },
        },
      });
    });

    revalidatePath("/admin/wallets");
    revalidatePath("/admin/resellers");
    revalidatePath("/reseller");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add balance.";
    return { success: false, error: message };
  }
}

/**
 * Releases every reseller-profit ledger entry whose clearance window has
 * elapsed since delivery, moving it from pending to real available balance.
 * Manual/admin-triggered for MVP — see `ResellerEarningsService`.
 */
export async function releaseMaturedResellerProfitAction(): Promise<
  { success: true; releasedCount: number; totalAmount: number } | { success: false; error: string }
> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const { releasedCount, totalAmount } = await ResellerEarningsService.releaseMaturedProfit({
      releasedBy: admin.id,
    });

    revalidatePath("/admin/wallets");
    revalidatePath("/reseller");

    return { success: true, releasedCount, totalAmount };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to release matured reseller profit.";
    return { success: false, error: message };
  }
}
