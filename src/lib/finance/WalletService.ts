import type {
  Order,
  Wallet,
  WalletTransaction,
  WalletSummary,
  WithdrawalRequest,
} from "@/lib/database";
import { getFinanceSettings } from "./config";
import { financeRepository } from "./repository";
import { PrismaWalletRepository } from "./PrismaWalletRepository";
import { walletProjectionService } from "./WalletProjectionService";

const appendOnlyRepo = new PrismaWalletRepository();

function isLiveDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export class WalletService {
  /**
   * Retrieves an existing wallet for a user/reseller or initializes a new one.
   */
  public static getOrCreateWallet(userId: string): Wallet {
    const existing = financeRepository.getWalletByUserId(userId);
    if (existing) {
      return existing;
    }

    const now = new Date();
    const newWallet: Wallet = {
      id: `wlt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      resellerId: null,
      totalBalance: 0,
      heldBalance: 0,
      availableBalance: 0,
      outstandingDue: 0,
      balance: 0,
      pendingBalance: 0,
      currency: "BDT",
      createdAt: now,
      updatedAt: now,
    };

    return financeRepository.saveWallet(newWallet);
  }

  /**
   * Returns a financial summary for a user's wallet.
   */
  public static async getWalletSummary(userId: string): Promise<WalletSummary> {
    if (isLiveDbConfigured()) {
      return walletProjectionService.getProjectedBalance(userId);
    }
    const wallet = this.getOrCreateWallet(userId);
    return {
      totalBalance: wallet.totalBalance,
      heldBalance: wallet.heldBalance,
      availableBalance: wallet.availableBalance,
      outstandingDue: wallet.outstandingDue,
    };
  }

  /**
   * Gets current available balance for a user.
   */
  public static getAvailableBalance(userId: string): number {
    const wallet = this.getOrCreateWallet(userId);
    return wallet.availableBalance;
  }

  /**
   * Gets outstanding due balance for a user.
   */
  public static getOutstandingDue(userId: string): number {
    const wallet = this.getOrCreateWallet(userId);
    return wallet.outstandingDue;
  }

  /**
   * Gets held balance for a user.
   */
  public static getHeldBalance(userId: string): number {
    const wallet = this.getOrCreateWallet(userId);
    return wallet.heldBalance;
  }

  /**
   * Deposits funds into a wallet via append-only ledger entry.
   */
  public static deposit(
    userId: string,
    amount: number,
    options?: { reference?: string; remarks?: string; createdBy?: string },
  ): { wallet: Wallet; transaction: WalletTransaction } {
    if (amount <= 0) {
      throw new Error("Deposit amount must be greater than zero");
    }

    const wallet = this.getOrCreateWallet(userId);
    const balanceBefore = wallet.availableBalance;
    const balanceAfter = balanceBefore + amount;

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      totalBalance: wallet.totalBalance + amount,
      availableBalance: balanceAfter,
      balance: balanceAfter,
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.appendLedgerEntry({
        userId,
        type: "deposit",
        amount,
        reference: options?.reference,
        referenceId: options?.reference,
        remarks: options?.remarks ?? "Wallet deposit",
        description: options?.remarks ?? "Wallet deposit",
        createdBy: options?.createdBy ?? "system",
      });
    }

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      orderId: null,
      type: "deposit",
      amount,
      balanceBefore,
      balanceAfter,
      reference: options?.reference ?? null,
      referenceId: options?.reference ?? null,
      remarks: options?.remarks ?? "Wallet deposit",
      description: options?.remarks ?? "Wallet deposit",
      createdBy: options?.createdBy ?? "system",
      createdAt: new Date(),
    };

    const savedTx = financeRepository.addTransaction(transaction);
    return { wallet: updatedWallet, transaction: savedTx };
  }

  /**
   * Holds security deposit amount via append-only ledger entry.
   */
  public static holdAmount(
    userId: string,
    amount: number,
    options?: { orderId?: string; reference?: string; remarks?: string; createdBy?: string },
  ): { wallet: Wallet; transaction: WalletTransaction } {
    if (amount <= 0) {
      throw new Error("Hold amount must be greater than zero");
    }

    const wallet = this.getOrCreateWallet(userId);
    if (wallet.availableBalance < amount) {
      throw new Error(
        `Insufficient available balance (BDT ${wallet.availableBalance}) to hold BDT ${amount}`,
      );
    }

    const balanceBefore = wallet.availableBalance;
    const balanceAfter = balanceBefore - amount;

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      availableBalance: balanceAfter,
      heldBalance: wallet.heldBalance + amount,
      balance: balanceAfter,
      pendingBalance: wallet.heldBalance + amount,
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.appendLedgerEntry({
        userId,
        orderId: options?.orderId,
        type: "hold",
        status: "HELD",
        amount,
        reference: options?.reference,
        referenceId: options?.orderId ?? options?.reference,
        remarks: options?.remarks ?? "Security deposit hold",
        description: options?.remarks ?? "Security deposit hold",
        createdBy: options?.createdBy ?? "system",
      });
    }

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      orderId: options?.orderId ?? null,
      type: "hold",
      amount,
      balanceBefore,
      balanceAfter,
      reference: options?.reference ?? null,
      referenceId: options?.orderId ?? options?.reference ?? null,
      remarks: options?.remarks ?? "Security deposit hold",
      description: options?.remarks ?? "Security deposit hold",
      createdBy: options?.createdBy ?? "system",
      createdAt: new Date(),
    };

    const savedTx = financeRepository.addTransaction(transaction);
    return { wallet: updatedWallet, transaction: savedTx };
  }

  /**
   * Releases a held amount back into available balance.
   */
  public static releaseHold(
    userId: string,
    amount: number,
    options: {
      orderId: string;
      reference?: string;
      remarks?: string;
      createdBy?: string;
      tx?: import("@prisma/client").Prisma.TransactionClient;
    },
  ): { wallet: Wallet; transaction: WalletTransaction } {
    if (amount <= 0) {
      throw new Error("Release amount must be greater than zero");
    }

    if (!options.orderId) {
      throw new Error("releaseHold requires orderId");
    }

    const wallet = this.getOrCreateWallet(userId);
    if (wallet.heldBalance < amount) {
      throw new Error(`Insufficient held balance (BDT ${wallet.heldBalance}) to release BDT ${amount}`);
    }

    const balanceBefore = wallet.availableBalance;
    const balanceAfter = balanceBefore + amount;
    const newHeld = wallet.heldBalance - amount;

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      heldBalance: newHeld,
      availableBalance: balanceAfter,
      balance: balanceAfter,
      pendingBalance: newHeld,
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.transitionLedgerHoldStatus(options.orderId, "RELEASED", options.tx);
    }

    // Find and update in-memory transaction status if exists
    let transaction = financeRepository.getTransactionsByWalletId(wallet.id).find((t) => t.orderId === options.orderId);
    if (transaction) {
      transaction.status = "RELEASED";
    } else {
      transaction = financeRepository.addTransaction({
        id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        walletId: wallet.id,
        orderId: options.orderId,
        type: "release",
        status: "RELEASED",
        amount,
        balanceBefore,
        balanceAfter,
        reference: options.reference ?? null,
        referenceId: options.orderId ?? options.reference ?? null,
        remarks: options.remarks ?? "Release held balance",
        description: options.remarks ?? "Release held balance",
        createdBy: options.createdBy ?? "system",
        createdAt: new Date(),
      });
    }

    return { wallet: updatedWallet, transaction };
  }

  /**
   * Consumes a held security deposit upon courier pickup (Risk Transfer Point).
   * Transition existing hold ledger transaction to CONSUMED status without creating duplicate hold entries.
   */
  public static consumeHold(
    userId: string,
    amount: number,
    options: {
      orderId: string;
      reference?: string;
      remarks?: string;
      createdBy?: string;
      tx?: import("@prisma/client").Prisma.TransactionClient;
    },
  ): { wallet: Wallet; transaction: WalletTransaction } {
    if (amount <= 0) {
      throw new Error("Consume amount must be greater than zero");
    }

    if (!options.orderId) {
      throw new Error("consumeHold requires orderId");
    }

    const wallet = this.getOrCreateWallet(userId);
    if (wallet.heldBalance < amount) {
      throw new Error(
        `Security hold consume failed: Wallet held balance (BDT ${wallet.heldBalance}) is less than requested consume amount (BDT ${amount}) for order '${options.orderId}'`,
      );
    }

    const balanceBefore = wallet.availableBalance;
    const newHeld = wallet.heldBalance - amount;
    const newTotal = wallet.totalBalance - amount;

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      heldBalance: newHeld,
      totalBalance: newTotal,
      pendingBalance: newHeld,
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.transitionLedgerHoldStatus(options.orderId, "CONSUMED", options.tx);
    }

    // Find and update in-memory transaction status if exists
    let transaction = financeRepository.getTransactionsByWalletId(wallet.id).find((t) => t.orderId === options.orderId);
    if (transaction) {
      transaction.status = "CONSUMED";
    } else {
      transaction = financeRepository.addTransaction({
        id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        walletId: wallet.id,
        orderId: options.orderId,
        type: "hold",
        status: "CONSUMED",
        amount,
        balanceBefore,
        balanceAfter: balanceBefore,
        reference: options.reference ?? null,
        referenceId: options.orderId ?? options.reference ?? null,
        remarks: options.remarks ?? "Security deposit consumed upon courier pickup",
        description: options.remarks ?? "Security deposit consumed upon courier pickup",
        createdBy: options.createdBy ?? "system",
        createdAt: new Date(),
      });
    }

    return { wallet: updatedWallet, transaction };
  }

  /**
   * Order Settlement executing inside transactional boundary.
   */
  public static settlement(params: {
    userId: string;
    orderId: string;
    securityDeposit: number;
    deliveryCost: number;
    createdBy?: string;
  }): { wallet: Wallet; transaction: WalletTransaction; order?: Order } {
    const { userId, orderId, securityDeposit, deliveryCost, createdBy } = params;

    const wallet = this.getOrCreateWallet(userId);
    const heldToRelease = Math.min(wallet.heldBalance, securityDeposit);

    const balanceBefore = wallet.availableBalance;
    let depositRefund = 0;
    let newOutstandingDue = wallet.outstandingDue;
    let transactionType: "deposit_refund" | "delivery_cost_deduction" = "deposit_refund";
    let transactionAmount = 0;
    let balanceAfter = balanceBefore;

    if (deliveryCost > securityDeposit) {
      const dueIncurred = deliveryCost - securityDeposit;
      depositRefund = 0;
      newOutstandingDue += dueIncurred;
      transactionType = "delivery_cost_deduction";
      transactionAmount = dueIncurred;
      balanceAfter = balanceBefore;
    } else {
      depositRefund = securityDeposit - deliveryCost;
      transactionType = "deposit_refund";
      transactionAmount = depositRefund;
      balanceAfter = balanceBefore + depositRefund;
    }

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      heldBalance: Math.max(0, wallet.heldBalance - heldToRelease),
      availableBalance: balanceAfter,
      totalBalance: wallet.totalBalance + depositRefund,
      outstandingDue: newOutstandingDue,
      balance: balanceAfter,
      pendingBalance: Math.max(0, wallet.heldBalance - heldToRelease),
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.appendLedgerEntry({
        userId,
        orderId,
        type: transactionType,
        amount: transactionAmount,
        reference: orderId,
        referenceId: orderId,
        remarks: `Settlement: ${transactionType}`,
        createdBy,
      });
    }

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      orderId,
      type: transactionType,
      amount: transactionAmount,
      balanceBefore,
      balanceAfter,
      reference: orderId,
      referenceId: orderId,
      remarks:
        transactionType === "delivery_cost_deduction"
          ? `Delivery cost deduction exceeding deposit (Security Deposit BDT ${securityDeposit}, Delivery Cost BDT ${deliveryCost})`
          : `Security deposit refund (Security Deposit BDT ${securityDeposit} - Delivery Cost BDT ${deliveryCost})`,
      description:
        transactionType === "delivery_cost_deduction"
          ? `Delivery cost deduction exceeding deposit (Security Deposit BDT ${securityDeposit}, Delivery Cost BDT ${deliveryCost})`
          : `Security deposit refund (Security Deposit BDT ${securityDeposit} - Delivery Cost BDT ${deliveryCost})`,
      createdBy: createdBy ?? "admin",
      createdAt: new Date(),
    };

    const savedTx = financeRepository.addTransaction(transaction);

    let updatedOrder: Order | undefined;
    const order = financeRepository.getOrderById(orderId);
    if (order) {
      updatedOrder = financeRepository.saveOrder({
        ...order,
        securityDeposit,
        deliveryCost,
        depositRefund,
        financialStatus: "SETTLED",
        settledAt: new Date(),
        settledBy: createdBy ?? "admin",
      });
    }

    return { wallet: updatedWallet, transaction: savedTx, order: updatedOrder };
  }

  /**
   * Clears or reduces an outstanding due.
   */
  public static clearOutstandingDue(
    userId: string,
    amount: number,
    options?: { reference?: string; remarks?: string; createdBy?: string },
  ): { wallet: Wallet; transaction: WalletTransaction } {
    if (amount <= 0) {
      throw new Error("Amount to clear must be greater than zero");
    }

    const wallet = this.getOrCreateWallet(userId);
    const balanceBefore = wallet.availableBalance;
    const newOutstanding = Math.max(0, wallet.outstandingDue - amount);

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      outstandingDue: newOutstanding,
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.appendLedgerEntry({
        userId,
        type: "adjustment",
        amount,
        reference: options?.reference,
        remarks: options?.remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
        createdBy: options?.createdBy ?? "admin",
      });
    }

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      orderId: null,
      type: "adjustment",
      amount,
      balanceBefore,
      balanceAfter: balanceBefore,
      reference: options?.reference ?? null,
      referenceId: options?.reference ?? null,
      remarks: options?.remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
      description: options?.remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
      createdBy: options?.createdBy ?? "admin",
      createdAt: new Date(),
    };

    const savedTx = financeRepository.addTransaction(transaction);
    return { wallet: updatedWallet, transaction: savedTx };
  }

  /**
   * Submits a pending withdrawal request.
   */
  public static withdrawal(params: {
    userId: string;
    amount: number;
    paymentMethod: string;
    accountNumber: string;
    remarks?: string;
  }): WithdrawalRequest {
    const { userId, amount, paymentMethod, accountNumber, remarks } = params;
    const settings = getFinanceSettings();

    if (amount < settings.minWithdrawalAmount) {
      throw new Error(
        `Minimum withdrawal amount is BDT ${settings.minWithdrawalAmount}. Requested BDT ${amount}`,
      );
    }

    if (!settings.supportedWithdrawalMethods.includes(paymentMethod)) {
      throw new Error(
        `Unsupported withdrawal method '${paymentMethod}'. Supported: ${settings.supportedWithdrawalMethods.join(", ")}`,
      );
    }

    const wallet = this.getOrCreateWallet(userId);

    if (wallet.availableBalance < amount) {
      throw new Error(
        `Insufficient available balance (BDT ${wallet.availableBalance}) for withdrawal of BDT ${amount}`,
      );
    }

    const now = new Date();
    const request: WithdrawalRequest = {
      id: `wdr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      amount,
      paymentMethod,
      accountNumber,
      status: "Pending",
      requestedAt: now,
      processedAt: null,
      processedBy: null,
      remarks: remarks ?? null,
      createdAt: now,
      updatedAt: now,
    };

    return financeRepository.saveWithdrawalRequest(request);
  }

  /**
   * Processes a withdrawal request inside transactional boundaries.
   */
  public static processWithdrawalRequest(
    requestId: string,
    status: "Approved" | "Rejected" | "Paid",
    options: { processedBy: string; remarks?: string },
  ): { request: WithdrawalRequest; wallet?: Wallet; transaction?: WalletTransaction } {
    const request = financeRepository.getWithdrawalRequestById(requestId);
    if (!request) {
      throw new Error(`Withdrawal request '${requestId}' not found`);
    }

    if (request.status === "Paid") {
      throw new Error(`Withdrawal request '${requestId}' has already been paid`);
    }

    if (status !== "Paid") {
      const updatedRequest = financeRepository.saveWithdrawalRequest({
        ...request,
        status,
        processedAt: new Date(),
        processedBy: options.processedBy,
        remarks: options.remarks ?? request.remarks,
      });
      return { request: updatedRequest };
    }

    const wallet = financeRepository.getWalletById(request.walletId);
    if (!wallet) {
      throw new Error(`Wallet not found for withdrawal request '${requestId}'`);
    }

    if (wallet.availableBalance < request.amount) {
      throw new Error(
        `Insufficient available balance (BDT ${wallet.availableBalance}) to complete payout of BDT ${request.amount}`,
      );
    }

    const balanceBefore = wallet.availableBalance;
    const balanceAfter = balanceBefore - request.amount;

    const updatedWallet = financeRepository.saveWallet({
      ...wallet,
      availableBalance: balanceAfter,
      totalBalance: wallet.totalBalance - request.amount,
      balance: balanceAfter,
    });

    if (isLiveDbConfigured()) {
      appendOnlyRepo.appendLedgerEntry({
        userId: wallet.userId,
        type: "withdrawal",
        amount: request.amount,
        reference: request.id,
        referenceId: request.id,
        remarks: options.remarks ?? `Withdrawal payout via ${request.paymentMethod}`,
        createdBy: options.processedBy,
      });
    }

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: wallet.id,
      orderId: null,
      type: "withdrawal",
      amount: request.amount,
      balanceBefore,
      balanceAfter,
      reference: request.id,
      referenceId: request.id,
      remarks: options.remarks ?? `Withdrawal payout via ${request.paymentMethod} (${request.accountNumber})`,
      description: options.remarks ?? `Withdrawal payout via ${request.paymentMethod} (${request.accountNumber})`,
      createdBy: options.processedBy,
      createdAt: new Date(),
    };

    const savedTx = financeRepository.addTransaction(transaction);

    const updatedRequest = financeRepository.saveWithdrawalRequest({
      ...request,
      status: "Paid",
      processedAt: new Date(),
      processedBy: options.processedBy,
      remarks: options.remarks ?? request.remarks,
    });

    return { request: updatedRequest, wallet: updatedWallet, transaction: savedTx };
  }

  /**
   * Validates a reseller's outstanding-due status and resolves the security
   * deposit amount for a new order — without writing any ledger entry.
   * Split out from `processOrderPlacement` (Phase 4A) because that method
   * required an `orderId` to write its hold entry, but at this point in
   * `OrderService.placeOrder` no real `Order.id` exists yet — the caller
   * writes the actual hold once the order has been created, referencing its
   * real id. Blocks placement if outstanding due is uncleared or available
   * balance can't cover the deposit.
   *
   * BTR-025: against a live database the checks run against the ledger
   * projection (`WalletProjectionService`) — the authoritative balance
   * source. The in-memory `financeRepository` wallet starts at zero in a
   * fresh process and diverges from the real ledger, so it is only used on
   * the no-database path (tests).
   */
  public static async validateOrderPlacement(userId: string): Promise<{ securityDeposit: number }> {
    const settings = getFinanceSettings();
    const securityDeposit = settings.securityDepositPerOrder;

    if (isLiveDbConfigured()) {
      const projection = await walletProjectionService.getProjectedBalance(userId);
      if (projection.outstandingDue > 0) {
        throw new Error(
          `Order placement blocked: You have an uncleared Outstanding Due of BDT ${projection.outstandingDue}. Please clear it to place new orders.`,
        );
      }
      if (projection.availableBalance < securityDeposit) {
        throw new Error(
          `Order rejected: Insufficient available balance (BDT ${projection.availableBalance}) for security deposit of BDT ${securityDeposit}`,
        );
      }
      return { securityDeposit };
    }

    const wallet = this.getOrCreateWallet(userId);

    if (wallet.outstandingDue > 0) {
      throw new Error(
        `Order placement blocked: You have an uncleared Outstanding Due of BDT ${wallet.outstandingDue}. Please clear it to place new orders.`,
      );
    }

    if (wallet.availableBalance < securityDeposit) {
      throw new Error(
        `Order rejected: Insufficient available balance (BDT ${wallet.availableBalance}) for security deposit of BDT ${securityDeposit}`,
      );
    }

    return { securityDeposit };
  }

  /**
   * @deprecated Superseded by `validateOrderPlacement()` + a caller-side
   * `holdAmount()` call once a real `Order.id` exists (Phase 4A) — this
   * method wrote its hold ledger entry under whatever `orderId` the caller
   * passed in *before* the order existed, which in practice was always a
   * throwaway placeholder, permanently disconnecting the ledger entry from
   * the order it was meant to represent. No longer called from
   * `OrderService.placeOrder`. Left in place only because it's covered by
   * existing test files that call it indirectly; do not add new callers.
   */
  public static processOrderPlacement(
    userId: string,
    orderId: string,
  ): { success: boolean; securityDeposit: number; wallet: Wallet; transaction: WalletTransaction } {
    const wallet = this.getOrCreateWallet(userId);

    if (wallet.outstandingDue > 0) {
      throw new Error(
        `Order placement blocked: You have an uncleared Outstanding Due of BDT ${wallet.outstandingDue}. Please clear it to place new orders.`,
      );
    }

    const settings = getFinanceSettings();
    const securityDeposit = settings.securityDepositPerOrder;

    if (wallet.availableBalance < securityDeposit) {
      throw new Error(
        `Order rejected: Insufficient available balance (BDT ${wallet.availableBalance}) for security deposit of BDT ${securityDeposit}`,
      );
    }

    const { wallet: updatedWallet, transaction } = this.holdAmount(userId, securityDeposit, {
      orderId,
      remarks: `Security deposit hold for order ${orderId}`,
    });

    const now = new Date();
    financeRepository.saveOrder({
      id: orderId,
      orderNumber: `ORD-${Date.now()}`,
      userId,
      resellerId: userId,
      status: "PENDING",
      currency: "BDT",
      subtotal: 0,
      discountTotal: 0,
      shippingTotal: 0,
      taxTotal: 0,
      grandTotal: 0,
      couponId: null,
      shippingAddressId: "",
      billingAddressId: null,
      placedAt: now,
      securityDeposit,
      deliveryCost: 0,
      depositRefund: 0,
      resellerProfit: 0,
      handedToCourierAt: null,
      courierReturnFee: 0,
      financialStatus: "HELD",
      settledAt: null,
      settledBy: null,
      createdAt: now,
      updatedAt: now,
    });

    return { success: true, securityDeposit, wallet: updatedWallet, transaction };
  }

  public static clearAll(): void {
    financeRepository.clearAll();
  }
}
