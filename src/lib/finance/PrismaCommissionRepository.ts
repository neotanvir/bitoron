import "server-only";
import { prisma } from "@/lib/prisma";
import type { CommissionStatus } from "@prisma/client";

export interface CreateCommissionRecordInput {
  orderId: string;
  orderItemId?: string | null;
  resellerId: string;
  grossProfit: number;
  platformFee: number;
  netCommission: number;
  holdUntil?: Date | null;
}

export class PrismaCommissionRepository {
  /**
   * Creates an immutable commission record linked to an order item.
   */
  public async createCommissionRecord(input: CreateCommissionRecordInput) {
    const {
      orderId,
      orderItemId,
      resellerId,
      grossProfit,
      platformFee,
      netCommission,
      holdUntil,
    } = input;

    return prisma.commissionRecord.create({
      data: {
        orderId,
        orderItemId: orderItemId ?? null,
        resellerId,
        grossProfit,
        platformFee,
        netCommission,
        status: "CREATED",
        holdUntil: holdUntil ?? null,
      },
    });
  }

  public async findById(id: string) {
    return prisma.commissionRecord.findUnique({
      where: { id },
      include: {
        order: { select: { id: true, orderNumber: true, status: true } },
        reseller: { select: { id: true, storeName: true } },
      },
    });
  }

  public async findByOrderId(orderId: string) {
    return prisma.commissionRecord.findMany({
      where: { orderId },
      orderBy: { createdAt: "desc" },
    });
  }

  public async listByReseller(
    resellerId: string,
    filters?: { status?: CommissionStatus; limit?: number; offset?: number },
  ) {
    const where = {
      resellerId,
      ...(filters?.status ? { status: filters.status } : {}),
    };

    const [total, records] = await Promise.all([
      prisma.commissionRecord.count({ where }),
      prisma.commissionRecord.findMany({
        where,
        take: filters?.limit ?? 50,
        skip: filters?.offset ?? 0,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return { total, records };
  }

  public async updateStatus(
    id: string,
    newStatus: CommissionStatus,
    dates?: { releasedAt?: Date; reversedAt?: Date },
  ) {
    return prisma.commissionRecord.update({
      where: { id },
      data: {
        status: newStatus,
        ...(dates?.releasedAt ? { releasedAt: dates.releasedAt } : {}),
        ...(dates?.reversedAt ? { reversedAt: dates.reversedAt } : {}),
      },
    });
  }
}
