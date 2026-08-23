import "server-only";
import { prisma } from "@/lib/prisma";
import { PrismaWalletRepository } from "./PrismaWalletRepository";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { getResellerProfitClearanceDays } from "@/lib/reseller/profitSettings";

const walletRepository = new PrismaWalletRepository();

export interface ReleaseMaturedProfitResult {
  releasedCount: number;
  totalAmount: number;
  entries: Array<{ orderId: string | null; userId: string; amount: number }>;
  /**
   * BTR-025: entries that failed to release — the batch continued past them
   * (per-entry isolation is this method's documented contract), and each
   * failure is audit-logged for follow-up instead of being silently lost.
   */
  failures: Array<{ orderId: string; error: string }>;
}

export class ResellerEarningsService {
  /**
   * Releases every PENDING `reseller_profit` ledger entry whose clearance
   * window (SystemSetting `reseller_profit_clearance_days`, default 7) has
   * elapsed since it was accrued at delivery — moving it from "pending" to
   * real, withdrawable available balance. Manual/admin-triggered for MVP;
   * a scheduled job can call this same function later without any change
   * to the release logic itself.
   *
   * Each entry is released in its own small transaction (status transition
   * is idempotent — `transitionProfitEntryStatus` no-ops if already
   * COMPLETED) so one bad row can't block the rest of the batch. Audit
   * logging happens after each transaction commits, matching the
   * eventually-consistent pattern already used everywhere else in this
   * codebase (e.g. `orderService.updateOrderStatus`).
   */
  public static async releaseMaturedProfit(options: {
    releasedBy: string;
  }): Promise<ReleaseMaturedProfitResult> {
    const clearanceDays = await getResellerProfitClearanceDays();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - clearanceDays);

    const matured = await prisma.walletTransaction.findMany({
      where: {
        type: "reseller_profit",
        status: "PENDING",
        withdrawalRequestId: null,
        createdAt: { lte: cutoff },
      },
      include: { wallet: { select: { userId: true } } },
      orderBy: { createdAt: "asc" },
    });

    const entries: ReleaseMaturedProfitResult["entries"] = [];
    const failures: ReleaseMaturedProfitResult["failures"] = [];

    for (const entry of matured) {
      if (!entry.orderId) continue;

      // BTR-025: per-entry isolation, matching this method's documented
      // contract — one bad row must not abort the rest of the batch. Before,
      // a throw here surfaced as an unhandled failure that blocked every
      // remaining release with no audit trail of which entries were skipped.
      try {
        await prisma.$transaction(async (tx) => {
          await walletRepository.transitionProfitEntryStatus(entry.orderId!, "COMPLETED", tx);
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await AuditLogService.logAction({
          actorId: options.releasedBy,
          action: "RESELLER_PROFIT_RELEASE_FAILED",
          targetType: "WalletTransaction",
          targetId: entry.id,
          remarks: `Failed to release BDT ${Number(entry.amount)} pending profit for order ${entry.orderId}: ${message}`,
        });
        failures.push({ orderId: entry.orderId, error: message });
        continue;
      }

      await AuditLogService.logAction({
        actorId: options.releasedBy,
        action: "RESELLER_PROFIT_RELEASED",
        targetType: "WalletTransaction",
        targetId: entry.id,
        remarks: `Released BDT ${Number(entry.amount)} pending profit for order ${entry.orderId} (accrued ${entry.createdAt.toISOString()}, clearance ${clearanceDays}d)`,
      });

      entries.push({ orderId: entry.orderId, userId: entry.wallet.userId, amount: Number(entry.amount) });
    }

    return {
      releasedCount: entries.length,
      totalAmount: entries.reduce((sum, e) => sum + e.amount, 0),
      entries,
      failures,
    };
  }

  /**
   * Reverses a PENDING `reseller_profit` entry — called from
   * `OrderService.updateOrderStatus` when an order transitions
   * DELIVERED -> RETURNED/REFUNDED, so profit is never paid out on an item
   * that was later returned. Only ever touches an entry that is still
   * PENDING (i.e. still inside its clearance window and not yet spendable):
   *
   * - PENDING          -> reversed (the normal case)
   * - REVERSED already -> no-op (idempotent; guards re-invocation)
   * - COMPLETED        -> NOT reversed. That profit has already been
   *   released to available balance and may already be withdrawn —
   *   silently clawing it back would violate the append-only,
   *   never-surprise-debit ledger invariant. Instead this is reported back
   *   as `requires-manual-review` so an admin can handle it deliberately
   *   (e.g. a manual adjustment entry), rather than the system doing it
   *   automatically.
   * - no entry at all  -> no-op (order never had reseller profit accrued,
   *   e.g. no resellerId, or it never reached DELIVERED).
   *
   * Pass `tx` to run atomically inside a caller's own transaction (e.g. the
   * order-status-update transaction) — in that case audit logging is the
   * caller's responsibility, since it shouldn't run before the outer
   * transaction is known to commit. Without `tx`, this opens its own
   * transaction and logs the outcome itself, for standalone/direct use.
   */
  public static async reverseAccruedProfit(
    orderId: string,
    reversedBy: string,
    reason?: string,
    tx?: import("@prisma/client").Prisma.TransactionClient,
  ): Promise<ProfitReversalOutcome> {
    const run = async (
      client: import("@prisma/client").Prisma.TransactionClient,
    ): Promise<ProfitReversalOutcome> => {
      const entry = await walletRepository.findLedgerEntryByOrderAndType(orderId, "reseller_profit", client);

      if (!entry) return { status: "no-profit-entry" };
      if (entry.status === "REVERSED") return { status: "already-reversed" };
      if (entry.status !== "PENDING") {
        return { status: "requires-manual-review", currentEntryStatus: entry.status };
      }

      await walletRepository.transitionProfitEntryStatus(orderId, "REVERSED", client);
      return { status: "reversed" };
    };

    if (tx) {
      return run(tx);
    }

    const outcome = await prisma.$transaction(run);

    if (outcome.status === "reversed") {
      await AuditLogService.logAction({
        actorId: reversedBy,
        action: "RESELLER_PROFIT_REVERSED",
        targetType: "Order",
        targetId: orderId,
        remarks: reason ?? `Reversed pending reseller profit for order ${orderId}`,
      });
    } else if (outcome.status === "requires-manual-review") {
      await AuditLogService.logAction({
        actorId: reversedBy,
        action: "RESELLER_PROFIT_REVERSAL_NEEDS_REVIEW",
        targetType: "Order",
        targetId: orderId,
        remarks: `Reseller profit for order ${orderId} was already '${outcome.currentEntryStatus}' — automatic reversal skipped, needs manual admin review. ${reason ?? ""}`.trim(),
      });
    }

    return outcome;
  }
}

export type ProfitReversalOutcome =
  | { status: "reversed" }
  | { status: "already-reversed" }
  | { status: "no-profit-entry" }
  | { status: "requires-manual-review"; currentEntryStatus: string };
