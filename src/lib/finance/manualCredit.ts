import type { Prisma } from "@prisma/client";
import { walletProjectionService } from "./WalletProjectionService";

/**
 * Server-side duplicate-credit protection for manual wallet credits.
 *
 * The admin reseller-profile flow credits the wallet BEFORE updating the
 * reseller row (see ResellerFormModal — the ordering is load-bearing: the
 * update action's revalidatePath cancels any later in-flight action). If that
 * update then fails, a naive retry recomputes the delta and would credit the
 * same amount a second time. The client keeps its own tally to avoid even
 * attempting the duplicate, but client state can be lost or stale — the
 * financial-integrity guarantee lives HERE, in the ledger write path itself.
 *
 * Mechanism: a caller-supplied stable `reference` (idempotency key) on the
 * ledger row. When a row with the same walletId + reference already exists,
 * the credit is treated as an already-applied replay and appends nothing.
 * This uses the existing nullable `WalletTransaction.reference` column —
 * no schema change. Sequential retries (the real-world failure mode, since
 * the modal disables submission while a save is in flight) are fully covered;
 * two truly concurrent identical requests would need a unique index on
 * (walletId, reference) to be separated with hard guarantees.
 */
export interface ManualCreditInput {
  walletId: string;
  amount: number;
  remarks?: string;
  /** Stable idempotency key — retries with the same reference never double-credit. */
  reference?: string;
  createdBy: string;
}

export interface ManualCreditResult {
  /** False when an existing ledger row with the same reference made this a no-op replay. */
  appended: boolean;
  balanceAfter: number;
}

/**
 * Appends one `deposit` entry to the immutable ledger, exactly the way
 * addWalletBalanceAction has always written it (projection-derived
 * balanceBefore/After inside the caller's transaction). When `reference` is
 * provided and a row with that reference already exists on the wallet, this
 * is an idempotent replay: nothing is appended and the current projected
 * balance is returned.
 */
export async function appendManualWalletCredit(
  db: Prisma.TransactionClient,
  input: ManualCreditInput,
): Promise<ManualCreditResult> {
  const wallet = await db.wallet.findUnique({ where: { id: input.walletId } });
  if (!wallet) {
    throw new Error("Wallet not found.");
  }

  const projection = await walletProjectionService.getProjectedBalance(wallet.userId, db);

  if (input.reference) {
    const existing = await db.walletTransaction.findFirst({
      where: { walletId: wallet.id, reference: input.reference },
      select: { id: true },
    });
    if (existing) {
      return { appended: false, balanceAfter: projection.availableBalance };
    }
  }

  await db.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: "deposit",
      status: "COMPLETED",
      amount: input.amount,
      balanceBefore: projection.availableBalance,
      balanceAfter: projection.availableBalance + input.amount,
      remarks: input.remarks ?? "Manual balance credit by admin",
      description: input.remarks ?? "Manual balance credit by admin",
      reference: input.reference ?? null,
      createdBy: input.createdBy,
    },
  });

  return { appended: true, balanceAfter: projection.availableBalance + input.amount };
}

/**
 * How much a reseller-profile "set wallet balance to `target`" edit must still
 * credit, given the balance at modal-open (`baseline`) and what this modal
 * session has already credited (`alreadyCredited`). Never negative — decreases
 * are not supported from that field (the ledger has no debit-adjustment type).
 */
export function computeWalletCreditDelta(
  target: number,
  baseline: number,
  alreadyCredited: number,
): number {
  return Math.max(0, target - (baseline + alreadyCredited));
}

/** Idempotency key for a reseller-profile balance adjustment. Same intended delta on retry → same key. */
export function resellerAdjustmentReference(resellerId: string, intentId: string, delta: number): string {
  return `reseller-adjust:${resellerId}:${intentId}:${delta.toFixed(2)}`;
}

/**
 * Idempotency key for a direct /admin/wallets "Add balance" submission.
 * Same amount retried in the same modal-open → same key (no-op replay);
 * a deliberately changed amount → a different key (a genuinely new credit).
 */
export function manualCreditReference(walletId: string, intentId: string, amount: number): string {
  return `manual-credit:${walletId}:${intentId}:${amount.toFixed(2)}`;
}
