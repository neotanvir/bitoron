"use server";

import { AuthService } from "@/lib/auth/AuthService";
import { DepositService } from "@/lib/services/DepositService";
import { WalletService } from "@/lib/finance/WalletService";
import { OrderService } from "@/lib/services";
import { requireRole } from "@/lib/auth/serverAuth";
import type { OrderStatus } from "@/lib/database";

/**
 * Helper to require an active Admin or Super Admin user.
 */
async function getAdminUser() {
  return requireRole(["ADMIN", "SUPER_ADMIN"]);
}

export async function approveResellerAction(resellerId: string) {
  const admin = await getAdminUser();
  return AuthService.approveReseller(resellerId, admin.id);
}

export async function suspendUserAction(userId: string) {
  const admin = await getAdminUser();
  return AuthService.suspendUser(userId, admin.id);
}

export async function approveDepositAction(requestId: string) {
  const admin = await getAdminUser();
  return DepositService.approveDeposit(requestId, admin.id);
}

export async function rejectDepositAction(requestId: string, remarks?: string) {
  const admin = await getAdminUser();
  return DepositService.rejectDeposit(requestId, admin.id, remarks);
}

export async function processWithdrawalAction(
  requestId: string,
  status: "Approved" | "Rejected" | "Paid" | "Processing",
  remarks?: string,
) {
  const admin = await getAdminUser();
  return WalletService.processWithdrawalRequest(requestId, status as "Approved" | "Rejected" | "Paid", {
    processedBy: admin.id,
    remarks,
  });
}

export async function updateOrderStatusAction(orderId: string, newStatus: OrderStatus, description?: string) {
  const admin = await getAdminUser();
  return OrderService.updateOrderStatus(orderId, newStatus, admin.id, description);
}

export async function settleOrderAction(orderId: string, deliveryCost: number) {
  const admin = await getAdminUser();
  return OrderService.settleOrder({ orderId, deliveryCost, settledBy: admin.id });
}
