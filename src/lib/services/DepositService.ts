import type { DepositRequest } from "@/lib/database";
import { WalletService } from "@/lib/finance/WalletService";
import { NotificationService } from "./NotificationService";
import { AuditLogService } from "./AuditLogService";

export class DepositService {
  private static depositRequests: DepositRequest[] = [];

  /**
   * Reseller submits a manual deposit request with a transaction ID.
   */
  public static submitDepositRequest(params: {
    userId: string;
    amount: number;
    paymentMethod: string;
    transactionId: string;
    remarks?: string;
  }): DepositRequest {
    const { userId, amount, paymentMethod, transactionId, remarks } = params;

    if (amount <= 0) {
      throw new Error("Deposit amount must be greater than zero");
    }

    if (!transactionId.trim()) {
      throw new Error("Transaction ID is required for verification");
    }

    const existingTx = this.depositRequests.find((d) => d.transactionId === transactionId.trim());
    if (existingTx) {
      throw new Error(`Deposit request with Transaction ID '${transactionId}' has already been submitted`);
    }

    const wallet = WalletService.getOrCreateWallet(userId);
    const now = new Date();

    const request: DepositRequest = {
      id: `dep_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      userId,
      amount,
      paymentMethod,
      transactionId: transactionId.trim(),
      status: "Pending",
      submittedAt: now,
      processedAt: null,
      processedBy: null,
      remarks: remarks ?? null,
      createdAt: now,
      updatedAt: now,
    };

    this.depositRequests.unshift(request);
    return request;
  }

  /**
   * Admin verifies transaction ID and approves deposit -> Credits reseller wallet, logs audit & notifies.
   * IDEMPOTENT: Rejects processing if status is not "Pending".
   */
  public static approveDeposit(requestId: string, processedBy: string): { request: DepositRequest } {
    const request = this.depositRequests.find((d) => d.id === requestId);
    if (!request) {
      throw new Error(`Deposit request '${requestId}' not found`);
    }

    if (request.status !== "Pending") {
      throw new Error(`Deposit request '${requestId}' is already ${request.status.toLowerCase()}`);
    }

    request.status = "Approved";
    request.processedAt = new Date();
    request.processedBy = processedBy;
    request.updatedAt = new Date();

    // Credit reseller wallet with ledger entry type "deposit"
    WalletService.deposit(request.userId, request.amount, {
      reference: request.transactionId,
      remarks: `Manual deposit approved (TxID: ${request.transactionId})`,
      createdBy: processedBy,
    });

    // Record audit log
    AuditLogService.logAction({
      actorId: processedBy,
      action: "DEPOSIT_APPROVED",
      targetType: "DepositRequest",
      targetId: request.id,
      remarks: `Approved deposit of BDT ${request.amount} (TxID: ${request.transactionId})`,
    });

    // Fire notification
    NotificationService.sendNotification({
      userId: request.userId,
      type: "DEPOSIT_APPROVED",
      title: "Deposit Approved",
      body: `Your deposit of BDT ${request.amount} (TxID: ${request.transactionId}) has been verified and credited to your wallet.`,
      data: { requestId: request.id, amount: request.amount, transactionId: request.transactionId },
    });

    return { request };
  }

  /**
   * Admin rejects deposit request with remarks.
   * IDEMPOTENT: Rejects processing if status is not "Pending".
   */
  public static rejectDeposit(requestId: string, processedBy: string, remarks?: string): DepositRequest {
    const request = this.depositRequests.find((d) => d.id === requestId);
    if (!request) {
      throw new Error(`Deposit request '${requestId}' not found`);
    }

    if (request.status !== "Pending") {
      throw new Error(`Deposit request '${requestId}' is already ${request.status.toLowerCase()}`);
    }

    request.status = "Rejected";
    request.processedAt = new Date();
    request.processedBy = processedBy;
    request.remarks = remarks ?? request.remarks;
    request.updatedAt = new Date();

    AuditLogService.logAction({
      actorId: processedBy,
      action: "DEPOSIT_REJECTED",
      targetType: "DepositRequest",
      targetId: request.id,
      remarks: remarks ?? `Rejected deposit request (TxID: ${request.transactionId})`,
    });

    return request;
  }

  public static getPendingDeposits(): DepositRequest[] {
    return this.depositRequests.filter((d) => d.status === "Pending");
  }

  public static getDepositRequestsByUser(userId: string): DepositRequest[] {
    return this.depositRequests.filter((d) => d.userId === userId);
  }

  public static clearAll(): void {
    this.depositRequests = [];
  }
}
