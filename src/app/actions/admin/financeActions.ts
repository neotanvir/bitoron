"use server";

import { resellerService } from "@/lib/services/resellerService";
import { auditService } from "@/lib/services/auditService";
import { eventBus } from "@/lib/events/eventBus";
import { revalidatePath } from "next/cache";

export async function approveCommissionAction(input: {
  commissionId: string;
  actorId?: string | null;
}) {
  await resellerService.approveCommissionAndCreditWallet(input.commissionId);

  await auditService.logEvent({
    userId: input.actorId ?? null,
    action: "COMMISSION_APPROVED",
    entityType: "Commission",
    entityId: input.commissionId,
    details: { commissionId: input.commissionId },
  });

  await eventBus.publish("COMMISSION_APPROVED", { commissionId: input.commissionId }, input.actorId);

  revalidatePath("/admin/wallets");
  revalidatePath("/admin/resellers");
}

export async function rejectWithdrawalAction(input: {
  withdrawalId: string;
  reason?: string;
  actorId?: string | null;
}) {
  await resellerService.rejectWithdrawalAndRefund(input.withdrawalId, input.reason);

  await auditService.logEvent({
    userId: input.actorId ?? null,
    action: "WITHDRAWAL_REJECTED",
    entityType: "Withdrawal",
    entityId: input.withdrawalId,
    details: { reason: input.reason },
  });

  await eventBus.publish("WITHDRAWAL_REJECTED", { withdrawalId: input.withdrawalId }, input.actorId);

  revalidatePath("/admin/withdrawals");
  revalidatePath("/admin/wallets");
}
