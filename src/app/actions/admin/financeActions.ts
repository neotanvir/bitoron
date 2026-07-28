"use server";

import { WalletService } from "@/lib/finance/WalletService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { revalidatePath } from "next/cache";

export async function approveCommissionAction(input: {
  commissionId: string;
  actorId?: string | null;
}) {
  if (input.actorId) {
    await AuditLogService.logAction({
      actorId: input.actorId,
      action: "COMMISSION_APPROVED",
      targetType: "Commission",
      targetId: input.commissionId,
    });
  }

  revalidatePath("/admin/wallets");
  revalidatePath("/admin/resellers");
}

export async function rejectWithdrawalAction(input: {
  withdrawalId: string;
  reason?: string;
  actorId?: string | null;
}) {
  if (input.withdrawalId) {
    await WalletService.processWithdrawalRequest(input.withdrawalId, "Rejected", {
      processedBy: input.actorId ?? "ADMIN",
      remarks: input.reason,
    });
  }

  await AuditLogService.logAction({
    actorId: input.actorId ?? "ADMIN",
    action: "WITHDRAWAL_REJECTED",
    targetType: "WithdrawalRequest",
    targetId: input.withdrawalId,
    remarks: input.reason,
  });

  revalidatePath("/admin/withdrawals");
  revalidatePath("/admin/wallets");
}
