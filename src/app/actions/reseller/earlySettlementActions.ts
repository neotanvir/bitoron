"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";

export interface RequestEarlySettlementInput {
  walletTransactionId: string;
  paymentMethod: string;
  accountNumber: string;
  remarks?: string;
}

/**
 * Allows an active reseller to request early settlement for a specific delivered order
 * profit entry currently inside its 7-day clearance window (`status = "PENDING"`).
 * Locks the `WalletTransaction` to the newly created `WithdrawalRequest` (`isEarlySettlement = true`).
 */
export async function requestEarlyProfitSettlementAction(
  input: RequestEarlySettlementInput,
): Promise<{ success: boolean; error?: string; withdrawalRequestId?: string }> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const targetTx = await prisma.walletTransaction.findUnique({
      where: { id: input.walletTransactionId },
      include: {
        wallet: true,
      },
    });

    if (!targetTx || targetTx.wallet.userId !== user.id) {
      return { success: false, error: "Pending profit entry not found or unauthorized." };
    }

    if (targetTx.type !== "reseller_profit" || targetTx.status !== "PENDING") {
      return { success: false, error: "Only pending reseller profit entries can be requested for early settlement." };
    }

    if (targetTx.withdrawalRequestId) {
      return { success: false, error: "This profit entry is already linked to an active or processed settlement request." };
    }

    const withdrawalRequest = await prisma.$transaction(async (tx) => {
      const req = await tx.withdrawalRequest.create({
        data: {
          walletId: targetTx.walletId,
          amount: targetTx.amount,
          paymentMethod: input.paymentMethod.trim() || "BANK_TRANSFER",
          accountNumber: input.accountNumber.trim(),
          isEarlySettlement: true,
          status: "Pending",
          remarks: input.remarks?.trim() || `Early settlement request for order ${targetTx.orderId ?? "N/A"}`,
        },
      });

      await tx.walletTransaction.update({
        where: { id: targetTx.id },
        data: { withdrawalRequestId: req.id },
      });

      return req;
    });

    await AuditLogService.logAction({
      actorId: user.id,
      action: "EARLY_SETTLEMENT_REQUESTED",
      targetType: "WithdrawalRequest",
      targetId: withdrawalRequest.id,
      remarks: `Requested early settlement of BDT ${Number(targetTx.amount)} pending profit for transaction ${targetTx.id}`,
    });

    return { success: true, withdrawalRequestId: withdrawalRequest.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to request early settlement.";
    return { success: false, error: message };
  }
}
