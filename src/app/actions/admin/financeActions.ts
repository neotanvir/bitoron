"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { appendManualWalletCredit } from "@/lib/finance/manualCredit";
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
  /** When a `reseller_profit` entry was released (status COMPLETED) or
   * reversed (status REVERSED) — sourced from the `AuditLog` entry written
   * at that moment (`RESELLER_PROFIT_RELEASED`/`RESELLER_PROFIT_REVERSED`),
   * since the ledger row itself has no `updatedAt` column and is mutated in
   * place rather than superseded. Null for PENDING entries or any other
   * transaction type. Read-only display enrichment — never used to compute
   * a balance. */
  resolvedAt: string | null;
}

export interface WithdrawalPaymentDetailsPayload {
  type?: "MFS" | "BANK_TRANSFER";
  provider?: string;
  mobileNumber?: string;
  accountType?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  branchName?: string;
  routingNumber?: string;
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
  paymentDetails?: WithdrawalPaymentDetailsPayload | null;
  status: string;
  isEarlySettlement?: boolean;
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

    // Profit release/reversal has no timestamp on the ledger row itself
    // (`WalletTransaction` has no `updatedAt` — release/reversal mutates
    // `status` in place). The only place that event's timestamp exists is
    // the `AuditLog` entry written alongside it (`ResellerEarningsService`
    // for release, `OrderService.updateOrderStatus` for reversal) — batch
    // that up for the transactions on this page rather than per-row.
    const releasedTxIds = dbTxs.filter((tx) => tx.type === "reseller_profit" && tx.status === "COMPLETED").map((tx) => tx.id);
    const reversedOrderIds = dbTxs
      .filter((tx) => tx.type === "reseller_profit" && tx.status === "REVERSED" && tx.orderId)
      .map((tx) => tx.orderId as string);

    const resolutionLogs = await prisma.auditLog.findMany({
      where: {
        OR: [
          { action: "RESELLER_PROFIT_RELEASED", entityType: "WalletTransaction", entityId: { in: releasedTxIds } },
          { action: "RESELLER_PROFIT_REVERSED", entityType: "Order", entityId: { in: reversedOrderIds } },
        ],
      },
      select: { action: true, entityType: true, entityId: true, createdAt: true },
    });

    const releasedAtByTxId = new Map<string, string>();
    const reversedAtByOrderId = new Map<string, string>();
    for (const log of resolutionLogs) {
      if (!log.entityId) continue;
      if (log.action === "RESELLER_PROFIT_RELEASED" && log.entityType === "WalletTransaction") {
        releasedAtByTxId.set(log.entityId, log.createdAt.toISOString());
      } else if (log.action === "RESELLER_PROFIT_REVERSED" && log.entityType === "Order") {
        reversedAtByOrderId.set(log.entityId, log.createdAt.toISOString());
      }
    }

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
      resolvedAt:
        tx.status === "COMPLETED"
          ? (releasedAtByTxId.get(tx.id) ?? null)
          : tx.status === "REVERSED" && tx.orderId
            ? (reversedAtByOrderId.get(tx.orderId) ?? null)
            : null,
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
      paymentDetails: w.paymentDetails ? (w.paymentDetails as WithdrawalPaymentDetailsPayload) : null,
      status: w.status,
      isEarlySettlement: w.isEarlySettlement,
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
 *
 * The "Pending" guard is a conditional `updateMany` (WHERE id AND status =
 * 'Pending'), claimed *before* the ledger entry is appended, rather than a
 * separate read-then-write check — a read-then-write here would let two
 * concurrent approve calls (or an approve racing a reject/cancel) both pass
 * the check and both append a payout, double-paying the same request.
 * Postgres serializes the two UPDATEs on the row; whichever runs second
 * finds status is no longer 'Pending' and claims 0 rows, so at most one
 * caller ever reaches the ledger-append step below.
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

      if (!withdrawal.isEarlySettlement) {
        const amount = Number(withdrawal.amount);

        // Compute real-time available balance via ledger projection inside the
        // transaction boundary. Excludes this withdrawal's own Pending
        // reservation — it's still Pending at this point, so without the
        // exclusion its amount would be reserved against itself and even an
        // exact-balance withdrawal would fail its own approval check.
        const projection = await walletProjectionService.getProjectedBalance(
          withdrawal.wallet.userId,
          tx,
          withdrawal.id,
        );

        if (projection.availableBalance < amount) {
          throw new Error(
            `Insufficient available balance (৳${projection.availableBalance.toFixed(2)}) to approve payout of ৳${amount.toFixed(2)}.`,
          );
        }
      }

      // Atomically claim the request — see function doc for why this must
      // be a conditional write, not a separate read-then-write.
      const claimed = await tx.withdrawalRequest.updateMany({
        where: { id: input.withdrawalId, status: "Pending" },
        data: {
          status: "Paid",
          processedAt: new Date(),
          processedBy: admin.id,
          remarks: input.notes ?? "Approved by admin",
        },
      });

      if (claimed.count === 0) {
        throw new Error(
          `Withdrawal request is already ${withdrawal.status} and cannot be approved.`,
        );
      }

      if (withdrawal.isEarlySettlement) {
        // Early settlement of pending profit: transition the linked reseller_profit entry to COMPLETED
        await tx.walletTransaction.updateMany({
          where: { withdrawalRequestId: withdrawal.id, type: "reseller_profit", status: "PENDING" },
          data: { status: "COMPLETED" },
        });
      } else {
        // Append an immutable withdrawal ledger entry for standard balance withdrawals
        const projection = await walletProjectionService.getProjectedBalance(
          withdrawal.wallet.userId,
          tx,
          withdrawal.id,
        );
        await tx.walletTransaction.create({
          data: {
            walletId: withdrawal.walletId,
            type: "withdrawal",
            status: "COMPLETED",
            amount: withdrawal.amount,
            balanceBefore: projection.availableBalance,
            balanceAfter: Math.max(0, projection.availableBalance - Number(withdrawal.amount)),
            referenceId: withdrawal.id,
            remarks: input.notes ?? `Withdrawal payout via ${withdrawal.paymentMethod}`,
            description: `Withdrawal payout approved by admin (${withdrawal.paymentMethod})`,
            createdBy: admin.id,
          },
        });
      }

      // In-app Notification for reseller
      await tx.notification.create({
        data: {
          userId: withdrawal.wallet.userId,
          type: withdrawal.isEarlySettlement ? "WITHDRAWAL_APPROVED" : "WITHDRAWAL_PAID",
          title: withdrawal.isEarlySettlement ? "Early Settlement Approved" : "Withdrawal Request Approved",
          body: withdrawal.isEarlySettlement
            ? `Your early profit settlement of BDT ${Number(withdrawal.amount)} has been approved.`
            : `Your withdrawal request of BDT ${Number(withdrawal.amount)} via ${withdrawal.paymentMethod} has been approved.`,
          data: { withdrawalRequestId: withdrawal.id, amount: Number(withdrawal.amount), isEarlySettlement: withdrawal.isEarlySettlement },
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: withdrawal.isEarlySettlement ? "EARLY_SETTLEMENT_APPROVED" : "WITHDRAWAL_APPROVED",
          entityType: "WithdrawalRequest",
          entityId: withdrawal.id,
          details: {
            remarks: input.notes ?? "Approved by admin",
            amount: Number(withdrawal.amount),
            paymentMethod: withdrawal.paymentMethod,
            isEarlySettlement: withdrawal.isEarlySettlement,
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
 * Rejects a withdrawal request in Prisma inside an atomic transaction. Same
 * conditional-claim pattern as `approveWithdrawalAction` — prevents a reject
 * racing an approve (or another reject) on the same request.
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
        include: { wallet: true },
      });

      if (!withdrawal) {
        throw new Error("Withdrawal request not found.");
      }

      const claimed = await tx.withdrawalRequest.updateMany({
        where: { id: input.withdrawalId, status: "Pending" },
        data: {
          status: "Rejected",
          processedAt: new Date(),
          processedBy: admin.id,
          remarks: input.reason ?? "Rejected by admin",
        },
      });

      if (claimed.count === 0) {
        throw new Error(
          `Withdrawal request is already ${withdrawal.status} and cannot be rejected.`,
        );
      }

      if (withdrawal.isEarlySettlement) {
        // Unlock the pending reseller_profit transaction by clearing its withdrawalRequestId
        await tx.walletTransaction.updateMany({
          where: { withdrawalRequestId: withdrawal.id },
          data: { withdrawalRequestId: null },
        });
      }

      // In-app Notification for reseller
      await tx.notification.create({
        data: {
          userId: withdrawal.wallet.userId,
          type: "WITHDRAWAL_REJECTED",
          title: withdrawal.isEarlySettlement ? "Early Settlement Rejected" : "Withdrawal Request Rejected",
          body: withdrawal.isEarlySettlement
            ? `Your early profit settlement request of BDT ${Number(withdrawal.amount)} was rejected. Reason: ${input.reason ?? "Rejected by admin"}`
            : `Your withdrawal request of BDT ${Number(withdrawal.amount)} was rejected. Reason: ${input.reason ?? "Rejected by admin"}`,
          data: { withdrawalRequestId: withdrawal.id, amount: Number(withdrawal.amount), isEarlySettlement: withdrawal.isEarlySettlement },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: withdrawal.isEarlySettlement ? "EARLY_SETTLEMENT_REJECTED" : "WITHDRAWAL_REJECTED",
          entityType: "WithdrawalRequest",
          entityId: withdrawal.id,
          details: { remarks: input.reason ?? "Rejected by admin", isEarlySettlement: withdrawal.isEarlySettlement },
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
 *
 * `input.reference` is an optional idempotency key: when a ledger row with the
 * same reference already exists on this wallet, the call succeeds as a no-op
 * replay instead of crediting again. This is the server-side guarantee that a
 * retried submission (e.g. after a later step in the admin flow failed) can
 * never double-credit — see lib/finance/manualCredit.ts.
 */
export async function addWalletBalanceAction(input: {
  walletId: string;
  amount: number;
  remarks?: string;
  reference?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      return { success: false, error: "Amount must be greater than zero." };
    }

    await prisma.$transaction(async (tx) => {
      const result = await appendManualWalletCredit(tx, {
        walletId: input.walletId,
        amount: input.amount,
        remarks: input.remarks,
        reference: input.reference,
        createdBy: admin.id,
      });

      if (!result.appended) {
        // Idempotent replay of an already-applied credit — no new ledger row,
        // and no audit entry either (nothing changed).
        return;
      }

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "WALLET_BALANCE_ADDED",
          entityType: "Wallet",
          entityId: input.walletId,
          details: { amount: input.amount, remarks: input.remarks ?? null, reference: input.reference ?? null },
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
