import type { Order, Wallet, WalletTransaction, WithdrawalRequest } from "@/lib/database";
import type { PaginatedResult, Pagination } from "../base";
import type { WalletRepository } from "../reseller";
import { prisma } from "@/lib/prisma";

export class PrismaWalletRepository implements WalletRepository {
  private mockWallets: Map<string, Wallet> = new Map();
  private mockTransactions: WalletTransaction[] = [];
  private mockWithdrawals: Map<string, WithdrawalRequest> = new Map();
  private mockOrders: Map<string, Order> = new Map();

  private isLiveDbConfigured(): boolean {
    return Boolean(process.env.DATABASE_URL);
  }

  public clearAll(): void {
    this.mockWallets.clear();
    this.mockTransactions = [];
    this.mockWithdrawals.clear();
    this.mockOrders.clear();
  }

  public async findById(id: string): Promise<Wallet | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.wallet.findUnique({ where: { id } });
      return record ? this.mapWallet(record) : null;
    }
    return Array.from(this.mockWallets.values()).find((w) => w.id === id) ?? null;
  }

  public async findByUser(userId: string): Promise<Wallet | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.wallet.findUnique({ where: { userId } });
      return record ? this.mapWallet(record) : null;
    }
    return this.mockWallets.get(userId) ?? null;
  }

  public async findByReseller(resellerId: string): Promise<Wallet | null> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.wallet.findUnique({ where: { resellerId } });
      return record ? this.mapWallet(record) : null;
    }
    return Array.from(this.mockWallets.values()).find((w) => w.resellerId === resellerId) ?? null;
  }

  public async getOrCreateWallet(userId: string): Promise<Wallet> {
    const existing = await this.findByUser(userId);
    if (existing) return existing;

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

    return this.create(newWallet);
  }

  public async findMany(params?: { pagination?: Pagination }): Promise<PaginatedResult<Wallet>> {
    const page = params?.pagination?.page ?? 1;
    const pageSize = params?.pagination?.pageSize ?? 20;

    if (this.isLiveDbConfigured()) {
      const [records, total] = await Promise.all([
        prisma.wallet.findMany({ skip: (page - 1) * pageSize, take: pageSize }),
        prisma.wallet.count(),
      ]);
      return { items: records.map(this.mapWallet), total, page, pageSize };
    }

    const items = Array.from(this.mockWallets.values()).slice((page - 1) * pageSize, page * pageSize);
    return { items, total: this.mockWallets.size, page, pageSize };
  }

  public async create(input: Wallet): Promise<Wallet> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.wallet.create({
        data: {
          id: input.id,
          userId: input.userId,
          resellerId: input.resellerId,
          totalBalance: input.totalBalance,
          heldBalance: input.heldBalance,
          availableBalance: input.availableBalance,
          outstandingDue: input.outstandingDue,
          currency: input.currency,
        },
      });
      return this.mapWallet(record);
    }
    this.mockWallets.set(input.userId, input);
    return input;
  }

  public async update(id: string, input: Partial<Wallet>): Promise<Wallet> {
    if (this.isLiveDbConfigured()) {
      const record = await prisma.wallet.update({
        where: { id },
        data: {
          totalBalance: input.totalBalance,
          heldBalance: input.heldBalance,
          availableBalance: input.availableBalance,
          outstandingDue: input.outstandingDue,
        },
      });
      return this.mapWallet(record);
    }
    const existing = Array.from(this.mockWallets.values()).find((w) => w.id === id);
    if (!existing) throw new Error(`Wallet '${id}' not found`);
    const updated = { ...existing, ...input, updatedAt: new Date() };
    this.mockWallets.set(existing.userId, updated);
    return updated;
  }

  public async delete(id: string): Promise<void> {
    if (this.isLiveDbConfigured()) {
      await prisma.wallet.delete({ where: { id } });
      return;
    }
    const existing = Array.from(this.mockWallets.values()).find((w) => w.id === id);
    if (existing) this.mockWallets.delete(existing.userId);
  }

  public async listTransactions(walletId: string, pagination?: Pagination): Promise<PaginatedResult<WalletTransaction>> {
    const page = pagination?.page ?? 1;
    const pageSize = pagination?.pageSize ?? 20;

    if (this.isLiveDbConfigured()) {
      const [records, total] = await Promise.all([
        prisma.walletTransaction.findMany({
          where: { walletId },
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: { createdAt: "desc" },
        }),
        prisma.walletTransaction.count({ where: { walletId } }),
      ]);
      return { items: records.map(this.mapTransaction), total, page, pageSize };
    }

    const filtered = this.mockTransactions.filter((tx) => tx.walletId === walletId);
    const items = filtered.slice((page - 1) * pageSize, page * pageSize);
    return { items, total: filtered.length, page, pageSize };
  }

  public async recordTransaction(
    walletId: string,
    input: Omit<WalletTransaction, "id" | "walletId" | "balanceAfter" | "createdAt">,
  ): Promise<WalletTransaction> {
    const wallet = await this.findById(walletId);
    if (!wallet) throw new Error(`Wallet '${walletId}' not found`);

    const balanceAfter = wallet.availableBalance;
    const transaction: WalletTransaction = {
      ...input,
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId,
      balanceAfter,
      createdAt: new Date(),
    };

    if (this.isLiveDbConfigured()) {
      const record = await prisma.walletTransaction.create({
        data: {
          id: transaction.id,
          walletId,
          orderId: transaction.orderId,
          type: transaction.type,
          amount: transaction.amount,
          balanceBefore: transaction.balanceBefore,
          balanceAfter: transaction.balanceAfter,
          reference: transaction.reference,
          referenceId: transaction.referenceId,
          remarks: transaction.remarks,
          description: transaction.description,
          createdBy: transaction.createdBy,
        },
      });
      return this.mapTransaction(record);
    }

    this.mockTransactions.unshift(transaction);
    return transaction;
  }

  /** TRANSACTION PERSISTENCE METHODS (Accept pre-computed domain states from services) */

  public async depositWithTransaction(params: {
    userId: string;
    amount: number;
    updatedWallet: Wallet;
    reference?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction }> {
    const { userId, amount, updatedWallet, reference, remarks, createdBy } = params;

    if (this.isLiveDbConfigured()) {
      return prisma.$transaction(async (tx) => {
        let walletRecord = await tx.wallet.findUnique({ where: { userId } });
        if (!walletRecord) {
          walletRecord = await tx.wallet.create({
            data: { userId, totalBalance: 0, heldBalance: 0, availableBalance: 0, outstandingDue: 0 },
          });
        }

        const updatedWalletRecord = await tx.wallet.update({
          where: { id: walletRecord.id },
          data: {
            totalBalance: updatedWallet.totalBalance,
            availableBalance: updatedWallet.availableBalance,
            heldBalance: updatedWallet.heldBalance,
            outstandingDue: updatedWallet.outstandingDue,
          },
        });

        const txRecord = await tx.walletTransaction.create({
          data: {
            walletId: walletRecord.id,
            type: "deposit",
            amount,
            balanceBefore: Number(walletRecord.availableBalance),
            balanceAfter: updatedWallet.availableBalance,
            reference: reference ?? null,
            referenceId: reference ?? null,
            remarks: remarks ?? "Wallet deposit",
            description: remarks ?? "Wallet deposit",
            createdBy: createdBy ?? "system",
          },
        });

        return { wallet: this.mapWallet(updatedWalletRecord), transaction: this.mapTransaction(txRecord) };
      });
    }

    this.mockWallets.set(userId, updatedWallet);

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: updatedWallet.id,
      orderId: null,
      type: "deposit",
      amount,
      balanceBefore: updatedWallet.availableBalance - amount,
      balanceAfter: updatedWallet.availableBalance,
      reference: reference ?? null,
      referenceId: reference ?? null,
      remarks: remarks ?? "Wallet deposit",
      description: remarks ?? "Wallet deposit",
      createdBy: createdBy ?? "system",
      createdAt: new Date(),
    };

    this.mockTransactions.unshift(transaction);
    return { wallet: updatedWallet, transaction };
  }

  public async holdWithTransaction(params: {
    userId: string;
    amount: number;
    updatedWallet: Wallet;
    orderId?: string;
    reference?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction }> {
    const { userId, amount, updatedWallet, orderId, reference, remarks, createdBy } = params;

    if (this.isLiveDbConfigured()) {
      return prisma.$transaction(async (tx) => {
        const walletRecord = await tx.wallet.findUnique({ where: { userId } });
        if (!walletRecord) throw new Error(`Wallet not found for user ${userId}`);

        const updatedWalletRecord = await tx.wallet.update({
          where: { id: walletRecord.id },
          data: {
            availableBalance: updatedWallet.availableBalance,
            heldBalance: updatedWallet.heldBalance,
          },
        });

        const txRecord = await tx.walletTransaction.create({
          data: {
            walletId: walletRecord.id,
            orderId: orderId ?? null,
            type: "hold",
            amount,
            balanceBefore: Number(walletRecord.availableBalance),
            balanceAfter: updatedWallet.availableBalance,
            reference: reference ?? null,
            referenceId: orderId ?? reference ?? null,
            remarks: remarks ?? "Security deposit hold",
            description: remarks ?? "Security deposit hold",
            createdBy: createdBy ?? "system",
          },
        });

        return { wallet: this.mapWallet(updatedWalletRecord), transaction: this.mapTransaction(txRecord) };
      });
    }

    this.mockWallets.set(userId, updatedWallet);

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: updatedWallet.id,
      orderId: orderId ?? null,
      type: "hold",
      amount,
      balanceBefore: updatedWallet.availableBalance + amount,
      balanceAfter: updatedWallet.availableBalance,
      reference: reference ?? null,
      referenceId: orderId ?? reference ?? null,
      remarks: remarks ?? "Security deposit hold",
      description: remarks ?? "Security deposit hold",
      createdBy: createdBy ?? "system",
      createdAt: new Date(),
    };

    this.mockTransactions.unshift(transaction);
    return { wallet: updatedWallet, transaction };
  }

  public async settleWithTransaction(params: {
    userId: string;
    orderId: string;
    securityDeposit: number;
    deliveryCost: number;
    updatedWallet: Wallet;
    transactionType: "deposit_refund" | "delivery_cost_deduction";
    transactionAmount: number;
    depositRefund: number;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction; order?: Order }> {
    const { userId, orderId, securityDeposit, deliveryCost, updatedWallet, transactionType, transactionAmount, depositRefund, createdBy } = params;

    if (this.isLiveDbConfigured()) {
      return prisma.$transaction(async (tx) => {
        const walletRecord = await tx.wallet.findUnique({ where: { userId } });
        if (!walletRecord) throw new Error(`Wallet for user '${userId}' not found`);

        const updatedWalletRecord = await tx.wallet.update({
          where: { id: walletRecord.id },
          data: {
            heldBalance: updatedWallet.heldBalance,
            availableBalance: updatedWallet.availableBalance,
            totalBalance: updatedWallet.totalBalance,
            outstandingDue: updatedWallet.outstandingDue,
          },
        });

        const txRecord = await tx.walletTransaction.create({
          data: {
            walletId: walletRecord.id,
            orderId,
            type: transactionType,
            amount: transactionAmount,
            balanceBefore: Number(walletRecord.availableBalance),
            balanceAfter: updatedWallet.availableBalance,
            reference: orderId,
            referenceId: orderId,
            remarks: `Order settlement (Deposit BDT ${securityDeposit}, Delivery Cost BDT ${deliveryCost})`,
            description: `Order settlement (Deposit BDT ${securityDeposit}, Delivery Cost BDT ${deliveryCost})`,
            createdBy: createdBy ?? "admin",
          },
        });

        const orderRecord = await tx.order.update({
          where: { id: orderId },
          data: {
            securityDeposit,
            deliveryCost,
            depositRefund,
            financialStatus: "SETTLED",
            settledAt: new Date(),
            settledBy: createdBy ?? "admin",
          },
        });

        return {
          wallet: this.mapWallet(updatedWalletRecord),
          transaction: this.mapTransaction(txRecord),
          order: this.mapOrder(orderRecord),
        };
      });
    }

    this.mockWallets.set(userId, updatedWallet);

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: updatedWallet.id,
      orderId,
      type: transactionType,
      amount: transactionAmount,
      balanceBefore: updatedWallet.availableBalance - (transactionType === "deposit_refund" ? depositRefund : 0),
      balanceAfter: updatedWallet.availableBalance,
      reference: orderId,
      referenceId: orderId,
      remarks: `Order settlement (Deposit BDT ${securityDeposit}, Delivery Cost BDT ${deliveryCost})`,
      description: `Order settlement (Deposit BDT ${securityDeposit}, Delivery Cost BDT ${deliveryCost})`,
      createdBy: createdBy ?? "admin",
      createdAt: new Date(),
    };

    this.mockTransactions.unshift(transaction);

    let updatedOrder: Order | undefined;
    const existingOrder = this.mockOrders.get(orderId);
    if (existingOrder) {
      updatedOrder = {
        ...existingOrder,
        securityDeposit,
        deliveryCost,
        depositRefund,
        financialStatus: "SETTLED",
        settledAt: new Date(),
        settledBy: createdBy ?? "admin",
      };
      this.mockOrders.set(orderId, updatedOrder);
    }

    return { wallet: updatedWallet, transaction, order: updatedOrder };
  }

  public saveWithdrawalRequest(req: WithdrawalRequest): WithdrawalRequest {
    this.mockWithdrawals.set(req.id, req);
    return req;
  }

  public async payoutWithTransaction(params: {
    requestId: string;
    processedBy: string;
    updatedWallet: Wallet;
    remarks?: string;
  }): Promise<{ request: WithdrawalRequest; wallet?: Wallet; transaction?: WalletTransaction }> {
    const { requestId, processedBy, updatedWallet, remarks } = params;

    if (this.isLiveDbConfigured()) {
      return prisma.$transaction(async (tx) => {
        const req = await tx.withdrawalRequest.findUnique({ where: { id: requestId } });
        if (!req) throw new Error(`Withdrawal request '${requestId}' not found`);

        const walletRecord = await tx.wallet.findUnique({ where: { id: req.walletId } });
        if (!walletRecord) throw new Error(`Wallet not found`);

        const updatedWalletRecord = await tx.wallet.update({
          where: { id: walletRecord.id },
          data: {
            availableBalance: updatedWallet.availableBalance,
            totalBalance: updatedWallet.totalBalance,
          },
        });

        const txRecord = await tx.walletTransaction.create({
          data: {
            walletId: walletRecord.id,
            type: "withdrawal",
            amount: Number(req.amount),
            balanceBefore: Number(walletRecord.availableBalance),
            balanceAfter: updatedWallet.availableBalance,
            reference: req.id,
            referenceId: req.id,
            remarks: remarks ?? `Withdrawal payout via ${req.paymentMethod}`,
            description: remarks ?? `Withdrawal payout via ${req.paymentMethod}`,
            createdBy: processedBy,
          },
        });

        const updatedReq = await tx.withdrawalRequest.update({
          where: { id: requestId },
          data: { status: "Paid", processedAt: new Date(), processedBy, remarks: remarks ?? req.remarks },
        });

        return {
          request: this.mapWithdrawalRequest(updatedReq),
          wallet: this.mapWallet(updatedWalletRecord),
          transaction: this.mapTransaction(txRecord),
        };
      });
    }

    const req = this.mockWithdrawals.get(requestId);
    if (!req) throw new Error(`Withdrawal request '${requestId}' not found`);

    this.mockWallets.set(updatedWallet.userId, updatedWallet);

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: updatedWallet.id,
      orderId: null,
      type: "withdrawal",
      amount: req.amount,
      balanceBefore: updatedWallet.availableBalance + req.amount,
      balanceAfter: updatedWallet.availableBalance,
      reference: req.id,
      referenceId: req.id,
      remarks: remarks ?? `Withdrawal payout via ${req.paymentMethod}`,
      description: remarks ?? `Withdrawal payout via ${req.paymentMethod}`,
      createdBy: processedBy,
      createdAt: new Date(),
    };

    this.mockTransactions.unshift(transaction);
    req.status = "Paid";
    req.processedAt = new Date();
    req.processedBy = processedBy;
    this.mockWithdrawals.set(requestId, req);

    return { request: req, wallet: updatedWallet, transaction };
  }

  public async clearOutstandingDueWithTransaction(params: {
    userId: string;
    amount: number;
    updatedWallet: Wallet;
    reference?: string;
    remarks?: string;
    createdBy?: string;
  }): Promise<{ wallet: Wallet; transaction: WalletTransaction }> {
    const { userId, amount, updatedWallet, reference, remarks, createdBy } = params;

    if (this.isLiveDbConfigured()) {
      return prisma.$transaction(async (tx) => {
        const walletRecord = await tx.wallet.findUnique({ where: { userId } });
        if (!walletRecord) throw new Error(`Wallet for user '${userId}' not found`);

        const updatedWalletRecord = await tx.wallet.update({
          where: { id: walletRecord.id },
          data: { outstandingDue: updatedWallet.outstandingDue },
        });

        const txRecord = await tx.walletTransaction.create({
          data: {
            walletId: walletRecord.id,
            type: "adjustment",
            amount,
            balanceBefore: Number(walletRecord.availableBalance),
            balanceAfter: Number(walletRecord.availableBalance),
            reference: reference ?? null,
            referenceId: reference ?? null,
            remarks: remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
            description: remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
            createdBy: createdBy ?? "admin",
          },
        });

        return { wallet: this.mapWallet(updatedWalletRecord), transaction: this.mapTransaction(txRecord) };
      });
    }

    this.mockWallets.set(userId, updatedWallet);

    const transaction: WalletTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      walletId: updatedWallet.id,
      orderId: null,
      type: "adjustment",
      amount,
      balanceBefore: updatedWallet.availableBalance,
      balanceAfter: updatedWallet.availableBalance,
      reference: reference ?? null,
      referenceId: reference ?? null,
      remarks: remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
      description: remarks ?? `Cleared BDT ${amount} of Outstanding Due`,
      createdBy: createdBy ?? "admin",
      createdAt: new Date(),
    };

    this.mockTransactions.unshift(transaction);
    return { wallet: updatedWallet, transaction };
  }

  // --- Helper Mapping Methods ---

  private mapWallet(record: unknown): Wallet {
    const r = record as Record<string, unknown>;
    const available = Number(r.availableBalance);
    const held = Number(r.heldBalance);
    return {
      id: String(r.id),
      userId: String(r.userId),
      resellerId: r.resellerId ? String(r.resellerId) : null,
      totalBalance: Number(r.totalBalance),
      heldBalance: held,
      availableBalance: available,
      outstandingDue: Number(r.outstandingDue),
      balance: available,
      pendingBalance: held,
      currency: String(r.currency || "BDT"),
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }

  private mapTransaction(record: unknown): WalletTransaction {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      walletId: String(r.walletId),
      orderId: r.orderId ? String(r.orderId) : null,
      type: r.type as WalletTransaction["type"],
      status: (r.status as WalletTransaction["status"]) ?? "COMPLETED",
      amount: Number(r.amount),
      balanceBefore: Number(r.balanceBefore),
      balanceAfter: Number(r.balanceAfter),
      reference: r.reference ? String(r.reference) : null,
      referenceId: r.referenceId ? String(r.referenceId) : null,
      remarks: r.remarks ? String(r.remarks) : null,
      description: r.description ? String(r.description) : null,
      createdBy: r.createdBy ? String(r.createdBy) : null,
      createdAt: new Date(r.createdAt as string | number | Date),
    };
  }

  private mapWithdrawalRequest(record: unknown): WithdrawalRequest {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      walletId: String(r.walletId),
      amount: Number(r.amount),
      paymentMethod: String(r.paymentMethod),
      accountNumber: String(r.accountNumber),
      status: r.status as WithdrawalRequest["status"],
      requestedAt: new Date(r.requestedAt as string | number | Date),
      processedAt: r.processedAt ? new Date(r.processedAt as string | number | Date) : null,
      processedBy: r.processedBy ? String(r.processedBy) : null,
      remarks: r.remarks ? String(r.remarks) : null,
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }

  private mapOrder(record: unknown): Order {
    const r = record as Record<string, unknown>;
    return {
      id: String(r.id),
      orderNumber: String(r.orderNumber),
      userId: String(r.userId),
      resellerId: r.resellerId ? String(r.resellerId) : null,
      status: r.status as Order["status"],
      financialStatus: r.financialStatus as Order["financialStatus"],
      currency: String(r.currency || "BDT"),
      subtotal: Number(r.subtotal),
      discountTotal: Number(r.discountTotal),
      shippingTotal: Number(r.shippingTotal),
      taxTotal: Number(r.taxTotal),
      grandTotal: Number(r.grandTotal),
      couponId: r.couponId ? String(r.couponId) : null,
      shippingAddressId: String(r.shippingAddressId),
      billingAddressId: r.billingAddressId ? String(r.billingAddressId) : null,
      placedAt: new Date(r.placedAt as string | number | Date),
      securityDeposit: Number(r.securityDeposit || 0),
      deliveryCost: Number(r.deliveryCost || 0),
      depositRefund: Number(r.depositRefund || 0),
      resellerProfit: Number(r.resellerProfit || 0),
      handedToCourierAt: r.handedToCourierAt ? new Date(r.handedToCourierAt as string | number | Date) : null,
      courierReturnFee: Number(r.courierReturnFee || 0),
      settledAt: r.settledAt ? new Date(r.settledAt as string | number | Date) : null,
      settledBy: r.settledBy ? String(r.settledBy) : null,
      createdAt: new Date(r.createdAt as string | number | Date),
      updatedAt: new Date(r.updatedAt as string | number | Date),
    };
  }
}
