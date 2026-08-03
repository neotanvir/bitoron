import { prisma } from "@/lib/prisma";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { NotificationService } from "@/lib/services/NotificationService";

export interface SettlementBatchResult {
  processedCount: number;
  totalProfitSettled: number;
  settledOrderIds: string[];
  errors: Array<{ orderId: string; error: string }>;
}

export class SettlementEngine {
  /**
   * Reconciles delivered orders awaiting settlement.
   * Atomically checks financialStatus == HELD inside a database transaction to prevent double credits.
   */
  public static async processPendingSettlements(options?: {
    orderIds?: string[];
    processedBy?: string;
  }): Promise<SettlementBatchResult> {
    const actor = options?.processedBy ?? "system_settlement_engine";

    const whereClause = options?.orderIds?.length
      ? { id: { in: options.orderIds }, financialStatus: "HELD" as const, status: "DELIVERED" as const }
      : { financialStatus: "HELD" as const, status: "DELIVERED" as const };

    const ordersToSettle = await prisma.order.findMany({
      where: whereClause,
      include: {
        items: true,
      },
    });

    const result: SettlementBatchResult = {
      processedCount: 0,
      totalProfitSettled: 0,
      settledOrderIds: [],
      errors: [],
    };

    for (const order of ordersToSettle) {
      try {
        if (!order.resellerId) {
          continue; // Non-reseller retail orders do not generate reseller wallet payouts
        }

        // Execute atomic settlement inside a serializable transaction to prevent race conditions
        const settledProfit = await prisma.$transaction(async (tx) => {
          // 1. Atomic optimistic lock: update only if financialStatus is still HELD
          const lockResult = await tx.order.updateMany({
            where: {
              id: order.id,
              financialStatus: "HELD",
            },
            data: {
              financialStatus: "SETTLED",
              status: "CLOSED",
              settledAt: new Date(),
              settledBy: actor,
            },
          });

          // If another process already settled this order, count is 0 -> abort to prevent duplicate credit
          if (lockResult.count === 0) {
            return null;
          }

          // 2. Idempotency check: ensure no existing settlement deposit transaction exists for this order
          const existingTx = await tx.walletTransaction.findFirst({
            where: {
              orderId: order.id,
              type: "deposit",
              reference: order.id,
            },
          });

          if (existingTx) {
            return null; // Already credited
          }

          // 3. Sum lineProfits from OrderItems
          const totalProfit = order.items.reduce((sum, item) => {
            return sum + Number(item.lineProfit || 0);
          }, 0);

          // 4. Update Wallet & Append Ledger Entry
          if (totalProfit > 0) {
            let wallet = await tx.wallet.findUnique({ where: { userId: order.userId } });
            if (!wallet) {
              wallet = await tx.wallet.create({
                data: {
                  userId: order.userId,
                  totalBalance: 0,
                  heldBalance: 0,
                  availableBalance: 0,
                  outstandingDue: 0,
                },
              });
            }

            const balanceBefore = Number(wallet.availableBalance);
            const balanceAfter = balanceBefore + totalProfit;

            await tx.wallet.update({
              where: { id: wallet.id },
              data: {
                availableBalance: balanceAfter,
                totalBalance: Number(wallet.totalBalance) + totalProfit,
              },
            });

            await tx.walletTransaction.create({
              data: {
                walletId: wallet.id,
                orderId: order.id,
                type: "deposit",
                status: "COMPLETED",
                amount: totalProfit,
                balanceBefore,
                balanceAfter,
                reference: order.id,
                referenceId: order.id,
                remarks: `Settlement payout for Order #${order.orderNumber} (Profit: BDT ${totalProfit})`,
                description: `Settlement payout for Order #${order.orderNumber}`,
                createdBy: actor,
              },
            });
          }

          return totalProfit;
        });

        if (settledProfit !== null) {
          result.processedCount++;
          result.totalProfitSettled += settledProfit;
          result.settledOrderIds.push(order.id);

          await AuditLogService.logAction({
            actorId: actor,
            action: "SETTLEMENT_EXECUTED",
            targetType: "Order",
            targetId: order.id,
            remarks: `Settlement Engine processed Order #${order.orderNumber}. Reseller Profit: BDT ${settledProfit}.`,
          });

          NotificationService.sendNotification({
            userId: order.userId,
            type: "WALLET_CREDITED",
            title: "Order Settlement Completed",
            body: `Order #${order.orderNumber} has been settled. BDT ${settledProfit} credited to your available balance.`,
            data: { orderId: order.id, profit: settledProfit },
          });
        }
      } catch (error) {
        result.errors.push({
          orderId: order.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }
}
