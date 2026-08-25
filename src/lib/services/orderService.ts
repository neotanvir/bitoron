import type {
  Order,
  OrderStatus,
  OrderTimeline,
  OrderNote,
  CourierTracking,
  SettlementRecord,
  PaymentMethod,
} from "@/lib/database";
import type { Prisma } from "@prisma/client";
import { WalletService } from "@/lib/finance/WalletService";
import { PrismaWalletRepository } from "@/lib/finance/PrismaWalletRepository";
import { ResellerEarningsService, type ProfitReversalOutcome } from "@/lib/finance/ResellerEarningsService";
import { NotificationService } from "./NotificationService";
import { AuditLogService } from "./AuditLogService";
import { dispatchOrderTimelineNotification } from "./OrderNotificationService";
import { PrismaOrderRepository } from "@/lib/orders/PrismaOrderRepository";
import { prisma } from "@/lib/prisma";
import { VALID_ORDER_TRANSITIONS } from "@/lib/admin/orderLifecycle";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { resolveResellerSecurityDeposit } from "@/lib/reseller/depositSettings";

const walletRepository = new PrismaWalletRepository();

const repository = new PrismaOrderRepository();

export class OrderService {
  private static orders: Order[] = [];
  private static timelines: OrderTimeline[] = [];
  private static notes: OrderNote[] = [];
  private static trackings: CourierTracking[] = [];
  private static settlements: SettlementRecord[] = [];

  /**
   * Places an order for a reseller while checking Outstanding Due block and holding security deposit.
   * For direct storefront orders (no resellerId), wallet checks are skipped — the security deposit
   * applies only to reseller accounts.
   *
   * BTR-024: when `tx` is provided, order creation (order number, coupon
   * usage, inventory deduction, order + items + timeline) AND the security
   * deposit hold ledger entry join the caller's transaction — one failed
   * operation rolls back all of them. Without `tx`, behavior is exactly the
   * previous standalone-transaction flow (kept for callers that haven't
   * migrated, e.g. admin order creation and the finance tests).
   */
  public static async placeOrder(
    params: {
      userId: string;
      resellerId?: string;
      items: Array<{ productId: string; variantId?: string | null; productName: string; sku?: string | null; unitPrice: number; unitCost: number; quantity: number }>;
      shippingAddressId: string;
      billingAddressId?: string;
      /** Optional per-order contact email — see schema comment on `Order.contactEmail`. Independent of `User.email`, since guest checkouts share one system account. */
      contactEmail?: string | null;
      couponId?: string;
      discountTotal?: number;
      /**
       * Delivery fee (BDT), resolved by the caller via
       * `calculateDeliveryFee()` (`@/lib/delivery/calculator`) — the single
       * shared delivery calculator every order-creation path must use.
       * Required, with no fallback here, so a caller can never silently ship
       * an order with a stale or hardcoded amount.
       */
      shippingTotal: number;
      /** Client-generated request key — lets a retried/duplicated submission be recognized instead of double-charged. */
      idempotencyKey?: string;
      /** Selected payment method for the order. */
      paymentMethod?: PaymentMethod | string | null;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<{ order: Order; timeline: OrderTimeline; timelineEntryId: string | null }> {
    const {
      userId,
      resellerId,
      items,
      shippingAddressId,
      billingAddressId,
      contactEmail,
      couponId,
      discountTotal = 0,
      shippingTotal,
      idempotencyKey,
      paymentMethod,
    } = params;

    // Security deposit check only applies to reseller-sourced orders. Direct
    // storefront customers (COD) are not subject to the wallet requirement.
    // Resolution only (outstanding-due check + amount) — the actual ledger
    // hold is written further down, *after* the real Order.id exists (Phase
    // 4A fix: this used to write the hold under a throwaway placeholder id
    // before the order was created, permanently disconnecting the ledger
    // entry from the order it belonged to and breaking later CONSUMED/
    // RELEASED transitions in updateOrderStatus).
    // BTR-025.1: Resolve wallet target user ID. For storefront/reseller panel
    // orders, userId is the buyer/reseller's own account. For admin-created
    // reseller orders, userId is the recipient customer, but wallet validation
    // and deposit hold creation MUST target the reseller's account (reseller.userId).
    let walletUserId = userId;
    if (resellerId) {
      const reseller = await (tx ?? prisma).reseller.findUnique({
        where: { id: resellerId },
        select: { userId: true },
      });
      if (!reseller) {
        throw new Error(`Order placement rejected: Attributed reseller (ID ${resellerId}) not found.`);
      }
      walletUserId = reseller.userId;
    }

    let securityDeposit = 0;
    if (resellerId) {
      const result = await WalletService.validateOrderPlacement(walletUserId);
      securityDeposit = result.securityDeposit;
    }

    // Enforce MSP Floor Check & Calculate Item Profits
    const productIds = items.map((i) => i.productId);
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        name: true,
        minSellingPrice: true,
        basePrice: true,
        cost: true,
        resellerPrice: true,
        variants: { orderBy: { position: "asc" }, take: 1, select: { id: true, resellerPrice: true, cost: true } },
      },
    });
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const itemsWithProfit = items.map((i) => {
      const product = productMap.get(i.productId);
      if (resellerId && product) {
        const mspFloor = Number(product.minSellingPrice || product.cost || 0);
        if (mspFloor > 0 && i.unitPrice < mspFloor) {
          throw new Error(
            `Order placement rejected: Customer selling price (BDT ${i.unitPrice}) for '${i.productName}' is below the Minimum Selling Price floor (MSP BDT ${mspFloor}).`,
          );
        }
      }

      // Reseller-attributed orders cost against what the reseller pays
      // (resellerPrice, falling back to the platform cost for products not
      // yet configured with one); direct orders cost against the platform's
      // own basePrice/cost, exactly as before.
      const variant = product?.variants[0];
      const baseCost = resellerId && product
        ? Number(variant?.resellerPrice ?? product.resellerPrice ?? product.cost)
        : (i.unitCost || Number(product?.basePrice || product?.cost || 0));
      const unitProfit = Math.max(0, i.unitPrice - baseCost);
      const lineProfit = unitProfit * i.quantity;
      // Bitoron's own true cost, independent of who's buying — unlike
      // baseCost above (which is the reseller's cost for attributed orders),
      // this is always the platform's own cost basis. Snapshotted separately
      // so reports can compute platform profit for attributed orders too,
      // where baseCost/unitCost holds the reseller's cost instead.
      const platformUnitCost = !product ? i.unitCost : Number(variant?.cost ?? product.cost ?? i.unitCost);
      // The storefront cart doesn't track variants, so resolve the product's
      // primary variant here — the same one used for stock/SKU elsewhere
      // (see storefrontProductService.ts) — so checkout can enforce the same
      // per-variant inventory rule the reseller panel already does.
      const variantId = i.variantId ?? product?.variants[0]?.id ?? null;
      return {
        ...i,
        variantId,
        unitCost: baseCost,
        unitProfit,
        lineProfit,
        platformLineCost: platformUnitCost * i.quantity,
      };
    });

    const subtotal = itemsWithProfit.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const resellerProfit = itemsWithProfit.reduce((sum, item) => sum + item.lineProfit, 0);
    const platformCost = itemsWithProfit.reduce((sum, item) => sum + item.platformLineCost, 0);

    const grandTotal = subtotal + shippingTotal - discountTotal;
    const now = new Date();

    // orderNumber is intentionally omitted here — repository.createOrder()
    // generates the real YYMMDD-NNNNN order number itself, atomically inside
    // the transaction the order row is created in (see generateOrderNumber()).
    // BTR-024: the caller's `tx` (when present) is threaded through so this
    // whole pipeline joins the unified checkout transaction.
    const created = await repository.createOrder(
      {
        idempotencyKey,
        userId,
        resellerId: resellerId ?? null,
        shippingAddressId,
        billingAddressId: billingAddressId ?? null,
        contactEmail: contactEmail ?? null,
        paymentMethod: paymentMethod ?? null,
        subtotal,
        shippingTotal,
        discountTotal,
        grandTotal,
        securityDeposit,
        resellerProfit,
        platformCost,
        couponId: couponId ?? null,
        items: itemsWithProfit.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          productName: i.productName,
          sku: i.sku ?? null,
          unitPrice: i.unitPrice,
          unitCost: i.unitCost,
          unitProfit: i.unitProfit,
          lineProfit: i.lineProfit,
          quantity: i.quantity,
        })),
      },
      tx,
    );

    // Now that the real Order.id exists, write the actual security-deposit
    // hold ledger entry against it (Phase 4A fix — see the note above).
    // BTR-024/025: the hold is always written through the append-only ledger
    // repository — joining the caller's transaction when provided, otherwise
    // in its own. Same entry WalletService.holdAmount produces (type "hold",
    // status HELD), so the later CONSUMED/RELEASED transitions in
    // updateOrderStatus keep working. The legacy in-memory holdAmount path
    // is retired from order placement: its precondition read a per-process
    // in-memory wallet that diverges from the real ledger — authoritative
    // validation happened above, against the ledger projection.
    if (resellerId && securityDeposit > 0) {
      await walletRepository.appendLedgerEntry(
        {
          userId: walletUserId,
          orderId: created.id,
          type: "hold",
          status: "HELD",
          amount: securityDeposit,
          referenceId: created.id,
          remarks: `Security deposit hold for order ${created.orderNumber}`,
          description: `Security deposit hold for order ${created.orderNumber}`,
          createdBy: "system",
        },
        tx,
      );
    }

    const mappedTimeline: OrderTimeline = {
      id: `tml_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId: created.id,
      status: "PENDING",
      financialStatus: "HELD",
      title: "Order Placed & Security Deposit Held",
      description: `Order ${created.orderNumber} placed. Held BDT ${securityDeposit} as security deposit.`,
      createdBy: userId,
      createdAt: now,
    };

    // The *real* OrderTimeline row `repository.createOrder` just wrote (via
    // its nested `timeline: { create: {...} }`) — not the synthetic
    // `mappedTimeline` above, which has no genuine database id. Returned to
    // the caller rather than dispatched from here: some callers (storefront
    // checkout) still need to attribute a reseller to the order *after*
    // `placeOrder` returns, and dispatching before that would let the
    // notification read a stale `resellerId`. Each caller is responsible
    // for calling `dispatchOrderTimelineNotification()` once the order is
    // in its final shape — see `checkoutActions.ts` and `createAdminOrderAction`.
    // BTR-024: read through the caller's transaction when there is one, so
    // the unified checkout flow sees its own uncommitted timeline row.
    const createdTimelineEntry = await (tx ?? prisma).orderTimeline.findFirst({
      where: { orderId: created.id },
      orderBy: { createdAt: "desc" },
    });

    return { order: created, timeline: mappedTimeline, timelineEntryId: createdTimelineEntry?.id ?? null };
  }

  /**
   * Updates order lifecycle status enforcing strict state machine transitions.
   */
  public static async updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    updatedBy: string,
    description?: string,
  ): Promise<{ order: Order; timeline: OrderTimeline }> {
    const existing = await prisma.order.findUnique({ where: { id: orderId } });
    if (!existing) {
      throw new Error(`Order '${orderId}' not found`);
    }

    const currentStatus = existing.status as OrderStatus;
    const allowed = VALID_ORDER_TRANSITIONS[currentStatus] || [];

    if (currentStatus !== newStatus && !allowed.includes(newStatus)) {
      throw new Error(
        `Invalid order status transition from '${currentStatus}' to '${newStatus}'. Allowed: [${allowed.join(", ")}]`,
      );
    }

    // Deposit-proof requirement is decided the moment an admin first moves a
    // reseller order out of PENDING (i.e. approves it), not at order
    // creation — a reseller shouldn't be asked to fund a deposit before
    // admin has even reviewed the order. Resolved once here (reusing
    // existing.depositProofStatus if it was already decided by an earlier
    // transition) and reused by the gate below.
    let resolvedDepositProofStatus = existing.depositProofStatus;
    if (
      currentStatus === "PENDING" &&
      newStatus !== "PENDING" &&
      newStatus !== "CANCELLED" &&
      existing.resellerId &&
      existing.depositProofStatus === "NOT_REQUIRED"
    ) {
      const reseller = await prisma.reseller.findUnique({
        where: { id: existing.resellerId },
        select: { userId: true, securityDepositOverride: true },
      });
      if (reseller) {
        const requiredDeposit = await resolveResellerSecurityDeposit(
          reseller.securityDepositOverride != null ? Number(reseller.securityDepositOverride) : null,
        );
        const walletProjection = await walletProjectionService.getProjectedBalance(reseller.userId);
        resolvedDepositProofStatus =
          walletProjection.totalBalance >= requiredDeposit ? "NOT_REQUIRED" : "PENDING_SUBMISSION";
      }
    }

    // Security deposit proof gate: a reseller order whose deposit proof
    // isn't yet verified cannot enter PROCESSING — cancellation is always
    // still allowed, and approval (PENDING -> HOLD_APPLIED) is always
    // allowed so admin can review an order before a deposit is even asked
    // for. Independent of the wallet hold/release/profit-accrual logic
    // below; this only blocks the transition itself.
    if (
      newStatus === "PROCESSING" &&
      existing.resellerId &&
      (resolvedDepositProofStatus === "PENDING_SUBMISSION" || resolvedDepositProofStatus === "SUBMITTED")
    ) {
      throw new Error(
        `Order cannot progress to Processing until its security deposit proof is verified (current proof status: '${resolvedDepositProofStatus}').`,
      );
    }

    // Structural idempotency guard: only a genuine transition INTO DELIVERED
    // accrues profit — re-running this on an order that's already DELIVERED
    // (e.g. an admin re-clicking, or a retried request) must never re-credit.
    // Combined with the defensive ledger-existence check below and the
    // @@unique([orderId, type]) DB constraint, this is protected at three
    // independent layers.
    const isEnteringDelivered = currentStatus !== "DELIVERED" && newStatus === "DELIVERED";

    // Same structural guard as isEnteringDelivered above, mirrored for the
    // reverse direction: this is only true for the single transition out of
    // DELIVERED into a post-delivery return/refund. No transition in
    // VALID_ORDER_TRANSITIONS ever leads back into DELIVERED, so
    // currentStatus can be "DELIVERED" at most once per order — this branch
    // structurally cannot fire twice for the same order.
    const isPostDeliveryReversal =
      currentStatus === "DELIVERED" && (newStatus === "RETURNED" || newStatus === "REFUNDED");

    const { profitReversalOutcome, timelineEntryId } = await prisma.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id: orderId },
        data: {
          status: newStatus as unknown as import("@prisma/client").$Enums.OrderStatus,
          updatedBy,
          ...(newStatus === "SHIPPED" ? { handedToCourierAt: new Date() } : {}),
          ...(resolvedDepositProofStatus !== existing.depositProofStatus
            ? { depositProofStatus: resolvedDepositProofStatus }
            : {}),
        },
      });

      const createdTimelineEntry = await tx.orderTimeline.create({
        data: {
          orderId,
          status: newStatus as unknown as import("@prisma/client").$Enums.OrderStatus,
          financialStatus: order.financialStatus,
          title: `Status updated to ${newStatus}`,
          description: description ?? `Order status updated to ${newStatus}`,
          createdBy: updatedBy,
        },
      });

      // BTR-024 inventory restoration — a genuine transition INTO CANCELLED
      // or RETURNED returns the stock deducted at placement. The
      // previous-status guard makes this fire at most once per order:
      // CANCELLED is terminal in VALID_ORDER_TRANSITIONS, RETURNED only ever
      // exits to CLOSED/REFUNDED (neither re-enters it), and same-status
      // no-op updates are excluded here. BTR-026: restoreInventoryForOrder
      // also resolves a primary-variant fallback for legacy items with no
      // variantId snapshot, and is reused (not duplicated) by the admin
      // operational correction path in orderActions.ts.
      const isEnteringCancelled = currentStatus !== "CANCELLED" && newStatus === "CANCELLED";
      const isEnteringReturned = currentStatus !== "RETURNED" && newStatus === "RETURNED";
      if (isEnteringCancelled || isEnteringReturned) {
        await OrderService.restoreInventoryForOrder(tx, orderId);
      }

      // Security deposit settlement:
      // 1. On DELIVERED: full deposit refund (depositAmount)
      // 2. On CANCELLED (pre-shipment): full deposit refund (depositAmount)
      const depositAmount = Number(existing.securityDeposit);
      const isPreShipmentCancel = newStatus === "CANCELLED" && !existing.handedToCourierAt;
      const isSettlementEligible =
        (isEnteringDelivered || isPreShipmentCancel) &&
        depositAmount > 0 &&
        existing.resellerId &&
        existing.financialStatus !== "SETTLED";

      if (isSettlementEligible && existing.resellerId) {
        const reseller = await tx.reseller.findUnique({
          where: { id: existing.resellerId },
          select: { userId: true },
        });

        if (reseller) {
          const alreadyRefunded = await walletRepository.findLedgerEntryByOrderAndType(
            orderId,
            "deposit_refund",
            tx,
          );

          if (!alreadyRefunded) {
            // BTR-025.2: A missing hold entry (offline payment proof deposit) returns null.
            const releasedHold = await walletRepository.transitionLedgerHoldStatus(orderId, "RELEASED", tx);

            // Appending a deposit_refund entry adds +amount to totalBalance.
            // For pre-shipment cancellations WITH an active hold, releasing the hold (HELD -> RELEASED)
            // ALREADY reduces heldBalance to 0, which restores availableBalance back to 100% of baseline.
            // Appending deposit_refund on pre-shipment cancellation with a hold creates a double-credit!
            // Therefore, deposit_refund is ONLY created when:
            // 1. Order is entering DELIVERED (the hold was CONSUMED at SHIPPED, so deposit needs refunding), OR
            // 2. Order is CANCELLED but NO ledger hold existed (releasedHold === null, e.g. offline deposit proof).
            const shouldAppendRefundEntry = isEnteringDelivered || (isPreShipmentCancel && releasedHold === null);
            const depositRefundAmount = shouldAppendRefundEntry ? depositAmount : 0;

            if (shouldAppendRefundEntry) {
              await walletRepository.appendLedgerEntry(
                {
                  userId: reseller.userId,
                  orderId,
                  type: "deposit_refund",
                  status: "COMPLETED",
                  amount: depositAmount,
                  referenceId: orderId,
                  remarks: isEnteringDelivered
                    ? `Security deposit refund on delivery of order #${existing.orderNumber}`
                    : `Security deposit refund for pre-shipment cancelled order #${existing.orderNumber}`,
                  description: isEnteringDelivered
                    ? `Security deposit refund on delivery of order #${existing.orderNumber}`
                    : `Security deposit refund for pre-shipment cancelled order #${existing.orderNumber}`,
                  createdBy: updatedBy,
                },
                tx,
              );
            }

            await tx.settlementRecord.create({
              data: {
                orderId,
                resellerId: existing.resellerId,
                securityDeposit: depositAmount,
                deliveryCost: 0,
                depositRefund: depositRefundAmount,
                outstandingDueIncurred: 0,
                settledBy: updatedBy,
              },
            });

            await tx.order.update({
              where: { id: orderId },
              data: {
                depositRefund: depositRefundAmount,
                deliveryCost: 0,
                financialStatus: "SETTLED",
                settledAt: new Date(),
                settledBy: updatedBy,
              },
            });
          }
        }
      } else if (depositAmount > 0 && existing.resellerId && newStatus === "SHIPPED") {
        // Same BTR-025 semantics as the RELEASED transition above: null means
        // no hold exists (offline-proof deposit), real errors propagate.
        await walletRepository.transitionLedgerHoldStatus(orderId, "CONSUMED", tx);
      }

      // Reseller profit accrual — atomic with the status write. The wallet
      // owner is ALWAYS resolved via resellerId -> Reseller.userId, never
      // Order.userId: for storefront orders attributed via a referral code,
      // Order.userId is the *customer's* own account, not the reseller's
      // (see checkoutActions.ts's after-the-fact resellerId attribution).
      const profitAmount = Number(existing.resellerProfit);
      if (isEnteringDelivered && existing.resellerId && profitAmount > 0) {
        const reseller = await tx.reseller.findUnique({
          where: { id: existing.resellerId },
          select: { userId: true },
        });

        if (reseller) {
          const alreadyCredited = await walletRepository.findLedgerEntryByOrderAndType(
            orderId,
            "reseller_profit",
            tx,
          );

          if (!alreadyCredited) {
            await walletRepository.appendLedgerEntry(
              {
                userId: reseller.userId,
                orderId,
                type: "reseller_profit",
                status: "PENDING",
                amount: profitAmount,
                referenceId: orderId,
                remarks: `Reseller profit accrued on delivery of order #${existing.orderNumber}`,
                description: `Reseller profit accrued on delivery of order #${existing.orderNumber}`,
                createdBy: updatedBy,
              },
              tx,
            );
          }
        }
      }

      // Post-delivery reversal — atomic with the status write, same tx as
      // accrual above. Reversal itself only ever moves a PENDING entry to
      // REVERSED (see ResellerEarningsService.reverseAccruedProfit); if the
      // profit already cleared (COMPLETED) it is intentionally left alone
      // and flagged for manual review instead of being auto-clawed-back.
      let profitReversalOutcome: ProfitReversalOutcome | null = null;
      if (isPostDeliveryReversal && existing.resellerId) {
        profitReversalOutcome = await ResellerEarningsService.reverseAccruedProfit(
          orderId,
          updatedBy,
          `Order #${existing.orderNumber} moved to ${newStatus} after delivery`,
          tx,
        );
      }

      return { order, profitReversalOutcome, timelineEntryId: createdTimelineEntry.id };
    });

    const updated = (await repository.findById(orderId))!;

    const timeline: OrderTimeline = {
      id: `tml_${Date.now()}`,
      orderId,
      status: newStatus,
      financialStatus: updated.financialStatus as unknown as import("@/lib/database").OrderFinancialStatus,
      title: `Status updated to ${newStatus}`,
      description: description ?? `Order status updated to ${newStatus}`,
      createdBy: updatedBy,
      createdAt: new Date(),
    };

    AuditLogService.logAction({
      actorId: updatedBy,
      action: `ORDER_STATUS_${newStatus}`,
      targetType: "Order",
      targetId: updated.id,
      remarks: description ?? `Updated order #${updated.orderNumber} status from ${currentStatus} to ${newStatus}`,
    });

    // Audit logging (and, on success, notifying the reseller) happens after
    // the transaction above is known to have committed — reverseAccruedProfit
    // was called with `tx` so it deliberately skipped its own audit logging.
    if (profitReversalOutcome) {
      if (profitReversalOutcome.status === "reversed") {
        await AuditLogService.logAction({
          actorId: updatedBy,
          action: "RESELLER_PROFIT_REVERSED",
          targetType: "Order",
          targetId: updated.id,
          remarks: `Reversed pending reseller profit for order #${updated.orderNumber} after status changed to ${newStatus}`,
        });

        if (existing.resellerId) {
          const reseller = await prisma.reseller.findUnique({
            where: { id: existing.resellerId },
            select: { userId: true },
          });
          if (reseller) {
            NotificationService.sendNotification({
              userId: reseller.userId,
              type: "ORDER_UPDATE",
              title: "Reseller profit reversed",
              body: `Order #${updated.orderNumber} was marked ${newStatus.toLowerCase()}, so its pending profit was reversed and will not be paid out.`,
              data: { orderId: updated.id, orderNumber: updated.orderNumber, newStatus },
            });
          }
        }
      } else if (profitReversalOutcome.status === "requires-manual-review") {
        await AuditLogService.logAction({
          actorId: updatedBy,
          action: "RESELLER_PROFIT_REVERSAL_NEEDS_REVIEW",
          targetType: "Order",
          targetId: updated.id,
          remarks: `Order #${updated.orderNumber} moved to ${newStatus}, but its reseller profit was already '${profitReversalOutcome.currentEntryStatus}' — automatic reversal skipped, needs manual admin review.`,
        });
      }
    }

    // Notification dispatch (Phase 3B) — the single call site for every
    // status transition, keyed to the real `OrderTimeline` row created
    // above. Replaces the previous separate SHIPPED/DELIVERED-only direct
    // calls (which, combined with `admin/orderActions.ts`'s additional
    // `eventBus.publish("ORDER_DELIVERED", ...)`, caused the DELIVERED
    // double-notification bug identified in the Phase 3A audit) — there is
    // now exactly one trigger per transition, covering every status, not
    // just the two someone remembered to hand-code. Fire-and-forget: a
    // notification failure must never affect the status transition itself,
    // which has already committed by this point.
    dispatchOrderTimelineNotification({ orderId, timelineEntryId }).catch((error) => {
      console.error("[OrderService.updateOrderStatus] Notification dispatch failed:", error);
    });

    return { order: updated, timeline };
  }

  /**
   * Restores inventory for every item on an order — the shared restock
   * mechanics behind the CANCELLED/RETURNED transition above, reused as-is
   * by the admin operational status-correction path (orderActions.ts's
   * correctOrderStatusAction, which bypasses VALID_ORDER_TRANSITIONS and so
   * computes its own duplicate-restoration guard before calling this).
   * Callers must run this inside the same transaction as the status write
   * it restores stock for.
   *
   * BTR-026: an OrderItem saved before the primary-variant snapshot existed
   * at order creation (see PrismaOrderRepository.createOrder) can have a
   * null variantId. Those fall back here to the product's current primary
   * (lowest-position) variant — the same convention used at deduction time —
   * so their stock still gets restored. A product with no variant at all, or
   * a variant with no Inventory row, has nothing to restore against and is
   * safely skipped (updateMany matches zero rows instead of throwing).
   */
  public static async restoreInventoryForOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const restockItems = await tx.orderItem.findMany({
      where: { orderId },
      select: { productId: true, variantId: true, quantity: true },
    });

    const productIdsNeedingFallback = [
      ...new Set(restockItems.filter((item) => !item.variantId).map((item) => item.productId)),
    ];
    const primaryVariantByProduct = new Map<string, string>();
    if (productIdsNeedingFallback.length > 0) {
      const primaryVariants = await tx.productVariant.findMany({
        where: { productId: { in: productIdsNeedingFallback } },
        orderBy: [{ productId: "asc" }, { position: "asc" }],
        select: { id: true, productId: true },
      });
      for (const variant of primaryVariants) {
        if (!primaryVariantByProduct.has(variant.productId)) {
          primaryVariantByProduct.set(variant.productId, variant.id);
        }
      }
    }

    for (const item of restockItems) {
      const variantId = item.variantId ?? primaryVariantByProduct.get(item.productId) ?? null;
      if (!variantId) continue;
      await tx.inventory.updateMany({
        where: { variantId },
        data: { quantity: { increment: item.quantity } },
      });
    }
  }

  /**
   * Re-deducts inventory for every item on an order — the symmetric counterpart
   * to restoreInventoryForOrder, used when an order is operationally reopened
   * from CANCELLED or RETURNED status back into an active status.
   *
   * BTR-026.1: Checks current available inventory before deducting. If any item
   * has insufficient stock to re-deduct, throws an Error so the caller's
   * transaction (and status write) rolls back cleanly without stranding negative
   * stock or producing phantom inventory leaks.
   */
  public static async deductInventoryForOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const items = await tx.orderItem.findMany({
      where: { orderId },
      select: { productId: true, variantId: true, quantity: true, productName: true },
    });

    const productIdsNeedingFallback = [
      ...new Set(items.filter((item) => !item.variantId).map((item) => item.productId)),
    ];
    const primaryVariantByProduct = new Map<string, string>();
    if (productIdsNeedingFallback.length > 0) {
      const primaryVariants = await tx.productVariant.findMany({
        where: { productId: { in: productIdsNeedingFallback } },
        orderBy: [{ productId: "asc" }, { position: "asc" }],
        select: { id: true, productId: true },
      });
      for (const variant of primaryVariants) {
        if (!primaryVariantByProduct.has(variant.productId)) {
          primaryVariantByProduct.set(variant.productId, variant.id);
        }
      }
    }

    const resolvedItems = items.map((item) => ({
      ...item,
      targetVariantId: item.variantId ?? primaryVariantByProduct.get(item.productId) ?? null,
    }));

    for (const item of resolvedItems) {
      if (!item.targetVariantId) continue;

      const updatedInv = await tx.inventory.updateMany({
        where: {
          variantId: item.targetVariantId,
          quantity: { gte: item.quantity },
        },
        data: {
          quantity: { decrement: item.quantity },
        },
      });

      if (updatedInv.count === 0) {
        throw new Error(
          `Cannot reopen order: insufficient stock available for "${item.productName}". Requested: ${item.quantity}.`,
        );
      }
    }
  }

  /**
   * Settles order security deposit for failed delivery / customer refusal.
   * Mandated Rule: refund = max(0, securityDeposit - failedDeliveryCharge)
   * If failedDeliveryCharge > securityDeposit: refund = 0, outstandingDue = charge - securityDeposit
   */
  public static async settleFailedDelivery(params: {
    orderId: string;
    failedDeliveryCharge: number;
    settledBy: string;
    remarks?: string;
  }): Promise<{ order: Order; settlement: SettlementRecord; refundAmount: number; dueIncurred: number }> {
    const { orderId, failedDeliveryCharge, settledBy, remarks } = params;
    const charge = Math.max(0, failedDeliveryCharge);

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id: orderId } });
      if (!existing) {
        throw new Error(`Order '${orderId}' not found`);
      }

      if (!existing.resellerId) {
        throw new Error(`Order '${orderId}' has no reseller assigned.`);
      }

      if (existing.status !== "RETURNED") {
        throw new Error(`Order '${orderId}' has status '${existing.status}', not RETURNED — failed delivery can only be settled once a delivery has actually failed/returned.`);
      }

      if (existing.financialStatus === "SETTLED") {
        throw new Error(`Order '${orderId}' has already been settled.`);
      }

      const reseller = await tx.reseller.findUnique({
        where: { id: existing.resellerId },
        select: { userId: true },
      });

      if (!reseller) {
        throw new Error(`Reseller user not found for reseller id '${existing.resellerId}'`);
      }

      const depositAmount = Number(existing.securityDeposit);
      const refundAmount = Math.max(0, depositAmount - charge);
      const dueIncurred = Math.max(0, charge - depositAmount);

      const alreadyRefunded = await walletRepository.findLedgerEntryByOrderAndType(
        orderId,
        "deposit_refund",
        tx,
      );
      const alreadyDeducted = await walletRepository.findLedgerEntryByOrderAndType(
        orderId,
        "delivery_cost_deduction",
        tx,
      );

      if (alreadyRefunded || alreadyDeducted) {
        throw new Error(`Order '${orderId}' already has a settlement ledger entry.`);
      }

      if (refundAmount > 0) {
        await walletRepository.appendLedgerEntry(
          {
            userId: reseller.userId,
            orderId,
            type: "deposit_refund",
            status: "COMPLETED",
            amount: refundAmount,
            referenceId: orderId,
            remarks:
              remarks ||
              `Security deposit refund net of failed delivery charge (Deposit BDT ${depositAmount} - Charge BDT ${charge} = BDT ${refundAmount})`,
            description:
              remarks ||
              `Security deposit refund net of failed delivery charge for order #${existing.orderNumber}`,
            createdBy: settledBy,
          },
          tx,
        );
      } else if (dueIncurred > 0) {
        await walletRepository.appendLedgerEntry(
          {
            userId: reseller.userId,
            orderId,
            type: "delivery_cost_deduction",
            status: "COMPLETED",
            amount: dueIncurred,
            referenceId: orderId,
            remarks:
              remarks ||
              `Delivery cost deduction exceeding security deposit (Deposit BDT ${depositAmount}, Charge BDT ${charge}, Due BDT ${dueIncurred})`,
            description:
              remarks ||
              `Delivery cost deduction exceeding security deposit for order #${existing.orderNumber}`,
            createdBy: settledBy,
          },
          tx,
        );

        await tx.wallet.update({
          where: { userId: reseller.userId },
          data: { outstandingDue: { increment: dueIncurred } },
        });
      }

      const settlement = await tx.settlementRecord.create({
        data: {
          orderId,
          resellerId: existing.resellerId,
          securityDeposit: depositAmount,
          deliveryCost: charge,
          depositRefund: refundAmount,
          outstandingDueIncurred: dueIncurred,
          settledBy,
        },
      });

      const finalFinancialStatus = dueIncurred > 0 ? "OUTSTANDING_DUE" : "SETTLED";

      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: "RETURNED",
          courierReturnFee: charge,
          deliveryCost: charge,
          depositRefund: refundAmount,
          financialStatus: finalFinancialStatus,
          settledAt: new Date(),
          settledBy,
        },
      });

      await tx.orderTimeline.create({
        data: {
          orderId,
          status: "RETURNED",
          financialStatus: finalFinancialStatus,
          title: "Failed delivery settled",
          description: `Failed delivery charge: ৳${charge}, Deposit Refund: ৳${refundAmount}${dueIncurred > 0 ? `, Outstanding Due: ৳${dueIncurred}` : ""}`,
          createdBy: settledBy,
        },
      });

      return { order: updatedOrder, settlement, refundAmount, dueIncurred };
    });

    return {
      order: result.order as unknown as Order,
      settlement: result.settlement as unknown as SettlementRecord,
      refundAmount: result.refundAmount,
      dueIncurred: result.dueIncurred,
    };
  }

  /**
   * Legacy settleOrder alias for backward-compatibility with tests.
   */
  public static async settleOrder(params: {
    orderId: string;
    deliveryCost: number;
    settledBy: string;
  }): Promise<{ order: Order; settlement: SettlementRecord }> {
    const res = await this.settleFailedDelivery({
      orderId: params.orderId,
      failedDeliveryCharge: params.deliveryCost,
      settledBy: params.settledBy,
    });
    return { order: res.order, settlement: res.settlement };
  }

  public static addOrderNote(orderId: string, noteText: string, isPrivate = true, createdBy = "system"): OrderNote {
    const note: OrderNote = {
      id: `nte_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      note: noteText,
      isPrivate,
      createdBy,
      createdAt: new Date(),
    };

    this.notes.unshift(note);
    return note;
  }

  public static updateCourierTracking(params: {
    orderId: string;
    courierName: string;
    trackingNumber: string;
    status: string;
    location?: string;
  }): CourierTracking {
    const { orderId, courierName, trackingNumber, status, location } = params;

    const tracking: CourierTracking = {
      id: `trk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      orderId,
      courierName,
      trackingNumber,
      status,
      location: location ?? null,
      updatedAt: new Date(),
      createdAt: new Date(),
    };

    this.trackings.unshift(tracking);
    return tracking;
  }

  public static async getOrderTimeline(orderId: string): Promise<OrderTimeline[]> {
    if (Boolean(process.env.DATABASE_URL)) {
      const records = await prisma.orderTimeline.findMany({
        where: { orderId },
        orderBy: { createdAt: "asc" },
      });
      return records.map((r) => ({
        id: r.id,
        orderId: r.orderId,
        status: r.status as OrderStatus,
        financialStatus: r.financialStatus as unknown as import("@/lib/database").OrderFinancialStatus,
        title: r.title,
        description: r.description,
        createdBy: r.createdBy,
        createdAt: r.createdAt,
      }));
    }
    return this.timelines.filter((t) => t.orderId === orderId);
  }

  public static getOrderNotes(orderId: string): OrderNote[] {
    return this.notes.filter((n) => n.orderId === orderId);
  }

  public static getCourierTracking(orderId: string): CourierTracking[] {
    return this.trackings.filter((t) => t.orderId === orderId);
  }

  public static clearAll(): void {
    this.orders = [];
    this.timelines = [];
    this.notes = [];
    this.trackings = [];
    this.settlements = [];
  }
}

export interface PlaceOrderInput {
  userId: string;
  resellerId?: string;
  items: Array<{
    productId: string;
    variantId?: string | null;
    productName: string;
    sku?: string | null;
    unitPrice: number;
    unitCost: number;
    quantity: number;
  }>;
  shippingAddressId: string;
  billingAddressId?: string;
  /** Optional per-order contact email — see schema comment on `Order.contactEmail`. */
  contactEmail?: string | null;
  couponId?: string;
  discountTotal?: number;
  /** Resolved via `calculateDeliveryFee()` — see `@/lib/delivery/calculator`. */
  shippingTotal: number;
  idempotencyKey?: string;
  paymentMethod?: PaymentMethod | string | null;
}

export const orderService = OrderService;
