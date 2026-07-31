"use server";

import { WalletService } from "@/lib/finance/WalletService";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";

export async function approveCommissionAction(input: {
  commissionId: string;
}) {
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "COMMISSION_APPROVED",
    targetType: "Commission",
    targetId: input.commissionId,
  });

  revalidatePath("/admin/wallets");
  revalidatePath("/admin/resellers");
}

export async function rejectWithdrawalAction(input: {
  withdrawalId: string;
  reason?: string;
}) {
  const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

  if (input.withdrawalId) {
    await WalletService.processWithdrawalRequest(input.withdrawalId, "Rejected", {
      processedBy: admin.id,
      remarks: input.reason,
    });
  }

  await AuditLogService.logAction({
    actorId: admin.id,
    action: "WITHDRAWAL_REJECTED",
    targetType: "WithdrawalRequest",
    targetId: input.withdrawalId,
    remarks: input.reason,
  });

  revalidatePath("/admin/withdrawals");
  revalidatePath("/admin/wallets");
}
