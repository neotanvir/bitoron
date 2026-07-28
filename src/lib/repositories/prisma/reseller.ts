import { prisma } from "@/lib/db/prisma";
import type {
  Commission,
  CommissionStatus,
  ID,
  Reseller,
  ResellerStatus,
  Wallet,
  WalletTransaction,
  WalletTransactionReason,
  WalletTransactionType,
  Withdrawal,
  WithdrawalMethod,
  WithdrawalStatus,
} from "@/lib/database";
import type {
  CommissionQuery,
  CommissionRepository,
  ResellerRepository,
  WalletRepository,
  WithdrawalQuery,
  WithdrawalRepository,
} from "../reseller";
import type { CreateInput, PaginatedResult, UpdateInput } from "../base";
import type {
  Reseller as PrismaReseller,
  Commission as PrismaCommission,
  Wallet as PrismaWallet,
  WalletTransaction as PrismaWalletTx,
  Withdrawal as PrismaWithdrawal,
} from "@prisma/client";

// Helper Transformers
function mapPrismaReseller(r: PrismaReseller): Reseller {
  return {
    id: r.id,
    userId: r.userId,
    storeName: r.storeName,
    storeSlug: r.storeSlug,
    status: r.status as ResellerStatus,
    commissionRate: Number(r.commissionRate),
    approvedAt: r.approvedAt,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function mapPrismaCommission(c: PrismaCommission): Commission {
  return {
    id: c.id,
    resellerId: c.resellerId,
    orderId: c.orderId,
    amount: Number(c.amount),
    rate: Number(c.rate),
    status: c.status as CommissionStatus,
    approvedAt: c.approvedAt,
    paidAt: c.paidAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function mapPrismaWallet(w: PrismaWallet): Wallet {
  return {
    id: w.id,
    resellerId: w.resellerId,
    balance: Number(w.balance),
    pendingBalance: Number(w.pendingBalance),
    currency: w.currency,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  };
}

function mapPrismaWalletTx(tx: PrismaWalletTx): WalletTransaction {
  return {
    id: tx.id,
    walletId: tx.walletId,
    type: tx.type as WalletTransactionType,
    reason: tx.reason as WalletTransactionReason,
    amount: Number(tx.amount),
    balanceAfter: Number(tx.balanceAfter),
    referenceId: tx.referenceId,
    description: tx.description,
    createdAt: tx.createdAt,
  };
}

function mapPrismaWithdrawal(w: PrismaWithdrawal): Withdrawal {
  return {
    id: w.id,
    resellerId: w.resellerId,
    walletId: w.walletId,
    amount: Number(w.amount),
    status: w.status as WithdrawalStatus,
    method: w.method as WithdrawalMethod,
    destination: (w.destination as Record<string, unknown>) || {},
    requestedAt: w.requestedAt,
    processedAt: w.processedAt,
    note: w.note,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// Prisma Reseller Repository
// ---------------------------------------------------------------------------
export class PrismaResellerRepository implements ResellerRepository {
  async findById(id: ID): Promise<Reseller | null> {
    const item = await prisma.reseller.findUnique({ where: { id } });
    return item ? mapPrismaReseller(item) : null;
  }

  async findByUser(userId: ID): Promise<Reseller | null> {
    const item = await prisma.reseller.findUnique({ where: { userId } });
    return item ? mapPrismaReseller(item) : null;
  }

  async findByStoreSlug(storeSlug: string): Promise<Reseller | null> {
    const item = await prisma.reseller.findUnique({ where: { storeSlug } });
    return item ? mapPrismaReseller(item) : null;
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Reseller>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.reseller.findMany({ skip: (page - 1) * pageSize, take: pageSize, orderBy: { createdAt: "desc" } }),
      prisma.reseller.count(),
    ]);

    return { items: items.map(mapPrismaReseller), total, page, pageSize };
  }

  async create(input: CreateInput<Reseller>): Promise<Reseller> {
    const item = await prisma.reseller.create({
      data: {
        userId: input.userId,
        storeName: input.storeName,
        storeSlug: input.storeSlug,
        status: input.status ?? "PENDING",
        commissionRate: input.commissionRate ?? 15.0,
        approvedAt: input.approvedAt,
      },
    });
    return mapPrismaReseller(item);
  }

  async update(id: ID, input: UpdateInput<Reseller>): Promise<Reseller> {
    const item = await prisma.reseller.update({ where: { id }, data: input });
    return mapPrismaReseller(item);
  }

  async delete(id: ID): Promise<void> {
    await prisma.reseller.update({ where: { id }, data: { status: "SUSPENDED" } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Commission Repository
// ---------------------------------------------------------------------------
export class PrismaCommissionRepository implements CommissionRepository {
  async findById(id: ID): Promise<Commission | null> {
    const item = await prisma.commission.findUnique({ where: { id } });
    return item ? mapPrismaCommission(item) : null;
  }

  async query(params: CommissionQuery): Promise<PaginatedResult<Commission>> {
    const page = params.pagination?.page || 1;
    const pageSize = params.pagination?.pageSize || 20;

    const where = {
      ...(params.resellerId ? { resellerId: params.resellerId } : {}),
      ...(params.status ? { status: params.status } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.commission.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.commission.count({ where }),
    ]);

    return { items: items.map(mapPrismaCommission), total, page, pageSize };
  }

  async updateStatus(commissionId: ID, status: CommissionStatus): Promise<Commission> {
    const updated = await prisma.commission.update({
      where: { id: commissionId },
      data: {
        status,
        ...(status === "APPROVED" ? { approvedAt: new Date() } : {}),
        ...(status === "PAID" ? { paidAt: new Date() } : {}),
      },
    });
    return mapPrismaCommission(updated);
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Commission>> {
    return this.query({ pagination: params?.pagination });
  }

  async create(input: CreateInput<Commission>): Promise<Commission> {
    const created = await prisma.commission.create({
      data: {
        resellerId: input.resellerId,
        orderId: input.orderId,
        amount: input.amount,
        rate: input.rate,
        status: input.status ?? "PENDING",
      },
    });
    return mapPrismaCommission(created);
  }

  async update(id: ID, input: UpdateInput<Commission>): Promise<Commission> {
    const updated = await prisma.commission.update({ where: { id }, data: input });
    return mapPrismaCommission(updated);
  }

  async delete(id: ID): Promise<void> {
    await prisma.commission.update({ where: { id }, data: { status: "CANCELLED" } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Wallet Repository — Atomic Double-Entry Ledger Engine
// ---------------------------------------------------------------------------
export class PrismaWalletRepository implements WalletRepository {
  async findById(id: ID): Promise<Wallet | null> {
    const item = await prisma.wallet.findUnique({ where: { id } });
    return item ? mapPrismaWallet(item) : null;
  }

  async findByReseller(resellerId: ID): Promise<Wallet | null> {
    const item = await prisma.wallet.findUnique({ where: { resellerId } });
    return item ? mapPrismaWallet(item) : null;
  }

  async listTransactions(walletId: ID, pagination?: { page: number; pageSize: number }): Promise<PaginatedResult<WalletTransaction>> {
    const page = pagination?.page || 1;
    const pageSize = pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.walletTransaction.findMany({
        where: { walletId },
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.walletTransaction.count({ where: { walletId } }),
    ]);

    return { items: items.map(mapPrismaWalletTx), total, page, pageSize };
  }

  /**
   * Double-Entry Ledger Enforcement:
   * Appends an immutable WalletTransaction entry AND updates the Wallet balance
   * atomically within a single SQL transaction (`prisma.$transaction()`).
   */
  async recordTransaction(
    walletId: ID,
    input: Omit<CreateInput<WalletTransaction>, "walletId" | "balanceAfter">
  ): Promise<WalletTransaction> {
    return prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: walletId } });

      let newBalance = Number(wallet.balance);
      if (input.type === "CREDIT") {
        newBalance += input.amount;
      } else if (input.type === "DEBIT") {
        if (newBalance < input.amount) {
          throw new Error(`Insufficient wallet balance (Current: ৳${newBalance}, requested debit: ৳${input.amount}).`);
        }
        newBalance -= input.amount;
      }

      await tx.wallet.update({
        where: { id: walletId },
        data: { balance: newBalance },
      });

      const ledgerTx = await tx.walletTransaction.create({
        data: {
          walletId,
          type: input.type,
          reason: input.reason,
          amount: input.amount,
          balanceAfter: newBalance,
          referenceId: input.referenceId ?? null,
          description: input.description ?? null,
        },
      });

      return mapPrismaWalletTx(ledgerTx);
    });
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Wallet>> {
    const page = params?.pagination?.page || 1;
    const pageSize = params?.pagination?.pageSize || 20;

    const [items, total] = await Promise.all([
      prisma.wallet.findMany({ skip: (page - 1) * pageSize, take: pageSize }),
      prisma.wallet.count(),
    ]);

    return { items: items.map(mapPrismaWallet), total, page, pageSize };
  }

  async create(input: CreateInput<Wallet>): Promise<Wallet> {
    const created = await prisma.wallet.create({
      data: {
        resellerId: input.resellerId,
        balance: input.balance ?? 0,
        pendingBalance: input.pendingBalance ?? 0,
        currency: input.currency ?? "BDT",
      },
    });
    return mapPrismaWallet(created);
  }

  async update(id: ID, input: UpdateInput<Wallet>): Promise<Wallet> {
    const updated = await prisma.wallet.update({ where: { id }, data: input });
    return mapPrismaWallet(updated);
  }

  async delete(id: ID): Promise<void> {
    await prisma.wallet.delete({ where: { id } });
  }
}

// ---------------------------------------------------------------------------
// Prisma Withdrawal Repository
// ---------------------------------------------------------------------------
export class PrismaWithdrawalRepository implements WithdrawalRepository {
  async findById(id: ID): Promise<Withdrawal | null> {
    const item = await prisma.withdrawal.findUnique({ where: { id } });
    return item ? mapPrismaWithdrawal(item) : null;
  }

  async query(params: WithdrawalQuery): Promise<PaginatedResult<Withdrawal>> {
    const page = params.pagination?.page || 1;
    const pageSize = params.pagination?.pageSize || 20;

    const where = {
      ...(params.resellerId ? { resellerId: params.resellerId } : {}),
      ...(params.status ? { status: params.status } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.withdrawal.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.withdrawal.count({ where }),
    ]);

    return { items: items.map(mapPrismaWithdrawal), total, page, pageSize };
  }

  async updateStatus(withdrawalId: ID, status: WithdrawalStatus): Promise<Withdrawal> {
    const updated = await prisma.withdrawal.update({
      where: { id: withdrawalId },
      data: {
        status,
        ...(status === "COMPLETED" || status === "REJECTED" ? { processedAt: new Date() } : {}),
      },
    });
    return mapPrismaWithdrawal(updated);
  }

  async findMany(params?: { pagination?: { page: number; pageSize: number } }): Promise<PaginatedResult<Withdrawal>> {
    return this.query({ pagination: params?.pagination });
  }

  async create(input: CreateInput<Withdrawal>): Promise<Withdrawal> {
    const created = await prisma.withdrawal.create({
      data: {
        resellerId: input.resellerId,
        walletId: input.walletId,
        amount: input.amount,
        status: input.status ?? "REQUESTED",
        method: input.method,
        destination: JSON.parse(JSON.stringify(input.destination)),
        requestedAt: input.requestedAt ?? new Date(),
        note: input.note,
      },
    });
    return mapPrismaWithdrawal(created);
  }

  async update(id: ID, input: UpdateInput<Withdrawal>): Promise<Withdrawal> {
    const updated = await prisma.withdrawal.update({
      where: { id },
      data: {
        ...input,
        destination: input.destination ? JSON.parse(JSON.stringify(input.destination)) : undefined,
      },
    });
    return mapPrismaWithdrawal(updated);
  }

  async delete(id: ID): Promise<void> {
    await prisma.withdrawal.update({ where: { id }, data: { status: "REJECTED" } });
  }
}
