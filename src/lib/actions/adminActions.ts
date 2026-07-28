"use server";

import { headers } from "next/headers";
import { AuthService } from "@/lib/auth/AuthService";
import { DepositService } from "@/lib/services/DepositService";
import { WalletService } from "@/lib/finance/WalletService";
import { OrderService } from "@/lib/services";
import { auth } from "@/lib/auth/betterAuth";
import { canApproveDeposits, canApproveWithdrawals, canManageProducts, canManageUsers } from "@/lib/auth/permissions";
import type { OrderStatus } from "@/lib/database";

/**
 * Resolves the current admin session via Better Auth. Throws if there is no
 * session or the user is not an active admin.
 */
async function getAdminSession() {
  const session = await auth.api.getSession({ headers: await headers() });
  const user = session?.user as unknown as { id: string; role: "ADMIN" | "RESELLER" | "CUSTOMER"; status: "ACTIVE" | "SUSPENDED" } | undefined;
  if (!user || user.role !== "ADMIN" || user.status !== "ACTIVE") {
    throw new Error("Unauthorized: Admin access required");
  }
  return user;
}

export async function approveResellerAction(resellerId: string) {
  const admin = await getAdminSession();
  if (!canManageUsers(admin)) throw new Error("Permission denied");
  return AuthService.approveReseller(resellerId, admin.id);
}

export async function suspendUserAction(userId: string) {
  const admin = await getAdminSession();
  if (!canManageUsers(admin)) throw new Error("Permission denied");
  return AuthService.suspendUser(userId, admin.id);
}

export async function approveDepositAction(requestId: string) {
  const admin = await getAdminSession();
  if (!canApproveDeposits(admin)) throw new Error("Permission denied");
  return DepositService.approveDeposit(requestId, admin.id);
}

export async function rejectDepositAction(requestId: string, remarks?: string) {
  const admin = await getAdminSession();
  if (!canApproveDeposits(admin)) throw new Error("Permission denied");
  return DepositService.rejectDeposit(requestId, admin.id, remarks);
}

export async function processWithdrawalAction(
  requestId: string,
  status: "Approved" | "Rejected" | "Paid" | "Processing",
  remarks?: string,
) {
  const admin = await getAdminSession();
  if (!canApproveWithdrawals(admin)) throw new Error("Permission denied");
  return WalletService.processWithdrawalRequest(requestId, status as "Approved" | "Rejected" | "Paid", {
    processedBy: admin.id,
    remarks,
  });
}

export async function updateOrderStatusAction(orderId: string, newStatus: OrderStatus, description?: string) {
  const admin = await getAdminSession();
  if (!canManageProducts(admin)) throw new Error("Permission denied");
  return OrderService.updateOrderStatus(orderId, newStatus, admin.id, description);
}

export async function settleOrderAction(orderId: string, deliveryCost: number) {
  const admin = await getAdminSession();
  if (!canApproveDeposits(admin)) throw new Error("Permission denied");
  return OrderService.settleOrder({ orderId, deliveryCost, settledBy: admin.id });
}
