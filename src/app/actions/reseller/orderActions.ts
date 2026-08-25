"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { resolveOrderAccess } from "@/lib/orders/orderAccess";
import { revalidatePath } from "next/cache";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { calculateDeliveryFee } from "@/lib/delivery/calculator";
import { dispatchOrderTimelineNotification } from "@/lib/services/OrderNotificationService";
import { generateOrderNumber } from "@/lib/orders/orderNumber";
import { sanitizeCheckoutError } from "@/lib/checkout/errorSanitizer";

export interface ResellerOrderItemInput {
  productId: string;
  variantId?: string | null;
  productName: string;
  sku?: string | null;
  unitCost: number;
  minSellingPrice: number;
  sellingPrice: number;
  quantity: number;
}

export interface CreateResellerOrderInput {
  customerName: string;
  customerPhone: string;
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    district: string;
    postcode?: string;
  };
  items: ResellerOrderItemInput[];
  deliveryMethod?: string;
  paymentMethod?: "CASH_ON_DELIVERY" | "BKASH" | "NAGAD" | "CARD";
  notes?: string;
}

/**
 * Fetches active products with primary variant & stock for reseller panel order creation.
 */
export async function getResellerProductsAction(): Promise<{
  success: boolean;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    cost: number;
    minSellingPrice: number;
    price: number;
    stockQuantity: number;
    variants: Array<{
      id: string;
      sku: string;
      name: string;
      price: number | null;
      cost: number | null;
      stockQuantity: number;
    }>;
  }>;
  error?: string;
}> {
  try {
    await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const dbProducts = await prisma.product.findMany({
      where: {
        status: "ACTIVE",
        deletedAt: null,
        isAvailableForResellers: true,
      },
      include: {
        variants: {
          include: { inventory: true },
        },
      },
      orderBy: { name: "asc" },
    });

    const products = dbProducts.map((p) => {
      // "cost" here is the reseller's purchase price (what they pay Bitoron),
      // not the platform's own internal cost — resellerPrice, falling back to
      // the shared cost field for products not yet configured with one.
      const resolvedResellerPrice = Number(p.resellerPrice ?? p.cost);
      const variants = p.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        name: v.name,
        price: v.price ? Number(v.price) : null,
        cost: Number(v.resellerPrice ?? p.resellerPrice ?? p.cost),
        stockQuantity: v.inventory?.quantity ?? 0,
      }));

      const stockQuantity = variants.reduce((sum, v) => sum + v.stockQuantity, 0);

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        cost: resolvedResellerPrice,
        minSellingPrice: Number(p.minSellingPrice),
        price: Number(p.price),
        stockQuantity,
        variants,
      };
    });

    return { success: true, products };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch catalog for reseller.";
    return { success: false, products: [], error: message };
  }
}

/**
 * Creates a reseller customer order directly from the reseller panel.
 * Automatically binds `order.resellerId` to the authenticated reseller profile.
 * Strictly enforces pricing invariant: sellingPrice >= minSellingPrice >= unitCost.
 * Executes atomic stock deduction inside prisma.$transaction to prevent overselling.
 */
export async function createResellerOrderAction(
  input: CreateResellerOrderInput,
): Promise<{ success: boolean; orderId?: string; orderNumber?: string; error?: string }> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const reseller = await prisma.reseller.findUnique({
      where: { userId: user.id },
    });

    if (!reseller) {
      return {
        success: false,
        error: "Active reseller profile required to place reseller orders.",
      };
    }

    if (reseller.status !== "ACTIVE") {
      return {
        success: false,
        error: `Your reseller account is currently ${reseller.status} and cannot place new orders.`,
      };
    }

    // BTR-027: block new orders while the reseller carries uncleared
    // outstanding due. Checked against the real ledger projection — the
    // same source the admin deposit gates read — not an in-memory wallet.
    const walletProjection = await walletProjectionService.getProjectedBalance(user.id);
    if (walletProjection.outstandingDue > 0) {
      return {
        success: false,
        error: "Order placement blocked: Please clear your outstanding due before placing new orders.",
      };
    }

    if (!input.customerName?.trim() || !input.customerPhone?.trim()) {
      return { success: false, error: "Customer name and phone number are required." };
    }

    if (
      !input.shippingAddress?.line1?.trim() ||
      !input.shippingAddress?.district?.trim() ||
      !input.shippingAddress?.city?.trim()
    ) {
      return { success: false, error: "Complete shipping address, district, and city/upazila are required." };
    }

    if (!input.items || input.items.length === 0) {
      return { success: false, error: "At least one product item is required." };
    }

    // Cost and the MSP floor are always resolved from the database — a
    // reseller freely chooses their markup (sellingPrice), but never the cost
    // or floor that markup is checked against. Trusting client-submitted
    // unitCost/minSellingPrice here would let a tampered request under-report
    // cost to inflate resellerProfit (the commission figure shown on the
    // reseller dashboard) or bypass the real MSP floor entirely.
    const productIds = [...new Set(input.items.map((i) => i.productId))];
    const dbProducts = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        status: "ACTIVE",
        deletedAt: null,
        AND: [{ OR: [{ isAvailableForResellers: true }, { isAvailableForCustomers: true }] }],
      },
      select: {
        id: true,
        price: true,
        cost: true,
        resellerPrice: true,
        minSellingPrice: true,
        variants: { select: { id: true, price: true, resellerPrice: true, cost: true } },
      },
    });
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const resolvedItems: Array<ResellerOrderItemInput & { platformCost: number }> = [];
    for (const item of input.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        return {
          success: false,
          error: `Product '${item.productName || item.productId}' is no longer available for resellers.`,
        };
      }
      const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
      // resellerCost = variant override -> product override -> platform cost.
      // Never trust the browser-submitted unitCost/minSellingPrice for this.
      resolvedItems.push({
        ...item,
        unitCost: Number(variant?.resellerPrice ?? product.resellerPrice ?? product.cost),
        minSellingPrice: Number(product.minSellingPrice ?? variant?.price ?? product.price),
        // Bitoron's own true cost, separate from the reseller's cost above —
        // needed so reports can compute platform profit on reseller orders.
        platformCost: Number(variant?.cost ?? product.cost),
      });
    }

    // Validate pricing invariant for each item: cost <= minSellingPrice <= sellingPrice
    for (const item of resolvedItems) {
      if (item.minSellingPrice < item.unitCost) {
        return {
          success: false,
          error: `Minimum selling price (৳${item.minSellingPrice}) cannot be less than cost (৳${item.unitCost}) for ${item.productName}.`,
        };
      }
      if (item.sellingPrice < item.minSellingPrice) {
        return {
          success: false,
          error: `Reseller selling price (৳${item.sellingPrice}) cannot be less than minimum selling price (৳${item.minSellingPrice}) for ${item.productName}.`,
        };
      }
    }

    // Same shared calculator storefront checkout and admin orders use —
    // resolved once, before the transaction, since it only reads settings.
    const { fee: deliveryFee } = await calculateDeliveryFee(
      input.shippingAddress.district,
      input.shippingAddress.city,
    );

    // Whether a security deposit proof is required is decided later, when an
    // admin first approves this order (OrderService.updateOrderStatus) — not
    // here at creation. This keeps the reseller from being asked to fund a
    // deposit before admin has even reviewed the order.
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Customer Address
      const address = await tx.address.create({
        data: {
          userId: user.id,
          fullName: input.customerName.trim(),
          phone: input.customerPhone.trim(),
          line1: input.shippingAddress.line1.trim(),
          line2: input.shippingAddress.line2?.trim() || null,
          city: input.shippingAddress.city.trim() || input.shippingAddress.district.trim(),
          district: input.shippingAddress.district.trim(),
          postcode: input.shippingAddress.postcode?.trim() || "1000",
          type: "SHIPPING",
        },
      });

      // Compute financial totals
      let subtotal = 0;
      let resellerProfit = 0;
      let platformCost = 0;

      const preparedItems = [];

      for (const item of resolvedItems) {
        const itemSubtotal = item.sellingPrice * item.quantity;
        const itemProfit = (item.sellingPrice - item.unitCost) * item.quantity;

        subtotal += itemSubtotal;
        resellerProfit += itemProfit;
        platformCost += item.platformCost * item.quantity;

        preparedItems.push({
          productId: item.productId,
          variantId: item.variantId || null,
          productName: item.productName,
          sku: item.sku || null,
          unitPrice: item.sellingPrice,
          unitCost: item.unitCost,
          unitProfit: item.sellingPrice - item.unitCost,
          lineProfit: itemProfit,
          quantity: item.quantity,
          lineTotal: itemSubtotal,
        });

        // B1: Atomic inventory reservation & reserved-aware oversell protection (M1)
        if (item.variantId) {
          const count = await tx.$executeRaw`
            UPDATE "Inventory"
            SET "quantity" = "quantity" - ${item.quantity}
            WHERE "variantId" = ${item.variantId}
              AND ("quantity" - "reserved") >= ${item.quantity}
          `;

          if (count === 0) {
            throw new Error(
              `Insufficient stock available for ${item.productName}. Requested: ${item.quantity}.`,
            );
          }
        }
      }

      // Generated inside this same transaction — see generateOrderNumber().
      const generatedOrderNumber = await generateOrderNumber(tx);

      const grandTotal = subtotal + deliveryFee;

      // Create Order
      const order = await tx.order.create({
        data: {
          orderNumber: generatedOrderNumber,
          userId: user.id,
          resellerId: reseller.id,
          status: "PENDING",
          financialStatus: "HELD",
          currency: "BDT",
          subtotal,
          discountTotal: 0,
          shippingTotal: deliveryFee,
          taxTotal: 0,
          grandTotal,
          resellerProfit,
          platformCost,
          shippingAddressId: address.id,
          createdBy: user.id,
          payments: {
            create: {
              method: "COD",
              amount: grandTotal,
              currency: "BDT",
              status: "PENDING",
            },
          },
          // depositProofStatus defaults to NOT_REQUIRED — whether a deposit
          // proof is actually needed is decided when admin approves the
          // order, not here at creation.
        },
      });

      // Create OrderItems
      await tx.orderItem.createMany({
        data: preparedItems.map((pi) => ({
          ...pi,
          orderId: order.id,
        })),
      });

      // Create OrderTimeline
      const createdTimelineEntry = await tx.orderTimeline.create({
        data: {
          orderId: order.id,
          status: "PENDING",
          financialStatus: "HELD",
          title: "Reseller Order Placed",
          description: `Order created by reseller ${reseller.storeName || user.name} for customer ${input.customerName}.`,
          createdBy: user.id,
        },
      });

      // Create AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "RESELLER_ORDER_CREATED",
          entityType: "Order",
          entityId: order.id,
          details: {
            orderNumber: order.orderNumber,
            resellerId: reseller.id,
            resellerProfit,
            grandTotal,
          },
        },
      });

      return { orderId: order.id, orderNumber: order.orderNumber, timelineEntryId: createdTimelineEntry.id };
    });

    revalidatePath("/reseller");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/wallets");

    dispatchOrderTimelineNotification({ orderId: result.orderId, timelineEntryId: result.timelineEntryId }).catch(
      (error) => {
        console.error("[createResellerOrderAction] Notification dispatch failed:", error);
      }
    );

    return { success: true, orderId: result.orderId, orderNumber: result.orderNumber };
  } catch (error) {
    const message = sanitizeCheckoutError(error, "Failed to create reseller order.");
    return { success: false, error: message };
  }
}

/**
 * Submits a reseller payout withdrawal request from the reseller panel.
 * Enforces transaction-level balance projection checks to prevent double-spending/concurrency.
 */
export interface RequestResellerWithdrawalInput {
  amount: number;
  paymentMethod: "BKASH" | "NAGAD" | "ROCKET" | "UPAY" | "BANK_TRANSFER";
  accountNumber: string;
  paymentDetails?: Record<string, unknown> | null;
  notes?: string;
}

export async function requestResellerWithdrawalAction(
  input: RequestResellerWithdrawalInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    if (!input.amount || input.amount <= 0) {
      return { success: false, error: "Withdrawal amount must be greater than zero." };
    }

    const resolvedAccountNumber = String(
      (input.paymentDetails?.mobileNumber as string | undefined) ||
      (input.paymentDetails?.accountNumber as string | undefined) ||
      input.accountNumber?.trim() ||
      "",
    );

    if (!resolvedAccountNumber) {
      return { success: false, error: "Account number/mobile details are required." };
    }

    // Validation based on payment method
    if (input.paymentMethod === "BANK_TRANSFER" && input.paymentDetails) {
      const bankName = String(input.paymentDetails.bankName || "").trim();
      const accountHolderName = String(input.paymentDetails.accountHolderName || "").trim();
      const accountNumber = String(input.paymentDetails.accountNumber || "").trim();
      const branchName = String(input.paymentDetails.branchName || "").trim();

      if (!bankName || !accountHolderName || !accountNumber || !branchName) {
        return {
          success: false,
          error: "Bank Name, Account Holder Name, Account Number, and Branch Name are required for bank transfers.",
        };
      }
    } else if (
      ["BKASH", "NAGAD", "ROCKET", "UPAY"].includes(input.paymentMethod) &&
      input.paymentDetails
    ) {
      const mobileNumber = String(input.paymentDetails.mobileNumber || "").trim();
      if (!mobileNumber) {
        return { success: false, error: "Mobile wallet phone number is required." };
      }
    }

    const reseller = await prisma.reseller.findUnique({
      where: { userId: user.id },
      include: { wallet: true },
    });

    if (!reseller) {
      return { success: false, error: "Active reseller profile required to request a withdrawal." };
    }

    if (reseller.status !== "ACTIVE") {
      return {
        success: false,
        error: `Your reseller account is currently ${reseller.status} and cannot request withdrawals.`,
      };
    }

    if (!reseller.wallet) {
      return { success: false, error: "Reseller wallet not found." };
    }

    await prisma.$transaction(async (tx) => {
      // B3: Check available balance using WalletProjectionService inside transaction boundary
      const projection = await walletProjectionService.getProjectedBalance(user.id, tx);

      if (projection.availableBalance < input.amount) {
        throw new Error(
          `Insufficient available balance (৳${projection.availableBalance.toFixed(2)}) for withdrawal request of ৳${input.amount.toFixed(2)}.`,
        );
      }

      const request = await tx.withdrawalRequest.create({
        data: {
          walletId: reseller.wallet!.id,
          amount: input.amount,
          paymentMethod: input.paymentMethod,
          accountNumber: resolvedAccountNumber,
          paymentDetails: (input.paymentDetails as object) ?? undefined,
          status: "Pending",
          remarks: input.notes?.trim() || null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "WITHDRAWAL_REQUESTED",
          entityType: "WithdrawalRequest",
          entityId: request.id,
          details: {
            amount: input.amount,
            paymentMethod: input.paymentMethod,
            accountNumber: resolvedAccountNumber,
            hasPaymentDetails: Boolean(input.paymentDetails),
          },
        },
      });
    });

    revalidatePath("/reseller");
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/wallets");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to submit withdrawal request.";
    return { success: false, error: message };
  }
}

/**
 * Lets a reseller cancel their own withdrawal request while it's still
 * Pending (before an admin has approved or rejected it). Reuses the
 * `Rejected` status — there's no separate `Cancelled` value in
 * `WithdrawalRequestStatus` — with `remarks`/audit action distinguishing a
 * reseller's own cancellation from an admin rejection. No ledger entry is
 * needed: a Pending request was never debited (see WalletProjectionService,
 * which already excludes it from availableBalance while pending), so
 * cancelling simply releases that reservation.
 *
 * Ownership and the Pending guard are enforced with the same conditional
 * `updateMany` claim used in `approveWithdrawalAction`/`rejectWithdrawalAction`,
 * so this can't race an admin's simultaneous approve/reject on the same request.
 */
export async function cancelWithdrawalRequestAction(input: {
  withdrawalId: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const reseller = await prisma.reseller.findUnique({
      where: { userId: user.id },
      include: { wallet: true },
    });
    if (!reseller?.wallet) {
      return { success: false, error: "Active reseller profile required." };
    }

    await prisma.$transaction(async (tx) => {
      const withdrawal = await tx.withdrawalRequest.findUnique({
        where: { id: input.withdrawalId },
      });

      if (!withdrawal || withdrawal.walletId !== reseller.wallet!.id) {
        throw new Error("Withdrawal request not found or not accessible.");
      }

      const claimed = await tx.withdrawalRequest.updateMany({
        where: { id: input.withdrawalId, status: "Pending" },
        data: {
          status: "Rejected",
          processedAt: new Date(),
          processedBy: user.id,
          remarks: "Cancelled by reseller",
        },
      });

      if (claimed.count === 0) {
        throw new Error(
          `Withdrawal request is already ${withdrawal.status} and cannot be cancelled.`,
        );
      }

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "WITHDRAWAL_CANCELLED_BY_RESELLER",
          entityType: "WithdrawalRequest",
          entityId: withdrawal.id,
          details: { amount: Number(withdrawal.amount) },
        },
      });
    });

    revalidatePath("/reseller");
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/wallets");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to cancel withdrawal request.";
    return { success: false, error: message };
  }
}

/**
 * Reseller submits payment proof for an order's outstanding security
 * deposit. The proof is an uploaded payment screenshot (recommended — see
 * `uploadDepositProofImageAction`) and/or free-form transaction details in
 * the note. Only valid while the order is awaiting submission or was
 * previously rejected (resubmission). Does not touch wallet balances or
 * order status — admin verification (`verifyOrderDepositProofAction`) is
 * what unblocks the order's own status transitions.
 */
export async function submitOrderDepositProofAction(input: {
  orderId: string;
  proofUrl?: string;
  note?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const hasImage = Boolean(input.proofUrl?.trim());
    const hasDetails = Boolean(input.note?.trim());
    if (!hasImage && !hasDetails) {
      return {
        success: false,
        error: "Provide a payment proof image (recommended) or your transaction details.",
      };
    }

    const reseller = await prisma.reseller.findUnique({ where: { userId: user.id } });
    if (!reseller) {
      return { success: false, error: "Active reseller profile required." };
    }

    const order = await prisma.order.findUnique({ where: { id: input.orderId } });
    if (!order || order.resellerId !== reseller.id) {
      return { success: false, error: "Order not found or not accessible." };
    }

    if (order.depositProofStatus !== "PENDING_SUBMISSION" && order.depositProofStatus !== "REJECTED") {
      return {
        success: false,
        error: `Deposit proof cannot be submitted while its status is '${order.depositProofStatus}'.`,
      };
    }

    await prisma.order.update({
      where: { id: input.orderId },
      data: {
        depositProofStatus: "SUBMITTED",
        depositProofUrl: input.proofUrl?.trim() || null,
        depositProofNote: input.note?.trim() || null,
        depositProofSubmittedAt: new Date(),
        depositProofRemarks: null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: "DEPOSIT_PROOF_SUBMITTED",
        entityType: "Order",
        entityId: input.orderId,
        details: { hasImage: hasImage, note: input.note?.trim() || null },
      },
    });

    revalidatePath("/reseller");
    revalidatePath("/admin/orders");

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to submit deposit proof.";
    return { success: false, error: message };
  }
}

export interface ResellerOrderDetailData {
  id: string;
  orderNumber: string;
  status: string;
  financialStatus: string;
  paymentMethod: string;
  placedAt: string;
  createdAt: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    district: string;
    postcode: string | null;
  } | null;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    sku: string | null;
    quantity: number;
    unitCost: number;
    sellingPrice: number;
    lineTotal: number;
    resellerProfit: number;
    imageUrl: string | null;
  }>;
  subtotal: number;
  shippingTotal: number;
  discountTotal: number;
  grandTotal: number;
  resellerProfit: number;
  /** Security deposit held against this order (0 unless proof was required/verified). */
  securityDeposit: number;
  /** Amount refunded from the deposit after a failed-delivery settlement; 0 until settled. */
  depositRefund: number;
  /** Courier's failed-delivery charge, recorded when the order was settled as RETURNED; 0 until settled. */
  deliveryCost: number;
  courierTracking: {
    courierName: string | null;
    trackingNumber: string | null;
    status: string | null;
  } | null;
  depositProof: {
    status: string;
    remarks: string | null;
    submittedAt: string | null;
  };
}

/**
 * Loads full customer order details for the reseller partner panel.
 * Reuses `resolveOrderAccess(orderId)` to strictly enforce order authorization
 * and ownership (`order.resellerId === reseller.id`).
 */
export async function getResellerOrderDetailAction(
  orderId: string,
): Promise<{ success: boolean; order?: ResellerOrderDetailData; error?: string }> {
  try {
    // Shared RBAC guard: ADMIN/SUPER_ADMIN/MANAGER allowed, RESELLER strictly scoped to order.resellerId === reseller.id
    await resolveOrderAccess(orderId);

    const dbOrder = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        shippingAddress: true,
        items: true,
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
        courierTrackings: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!dbOrder) {
      return { success: false, error: "Order not found or not accessible." };
    }

    const productIds = [...new Set(dbOrder.items.map((i) => i.productId))];
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        images: {
          orderBy: { position: "asc" },
          take: 1,
          select: { url: true, mediaAsset: { select: { publicUrl: true } } },
        },
      },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const latestTracking = dbOrder.courierTrackings[0];
    const latestPayment = dbOrder.payments[0];

    const orderData: ResellerOrderDetailData = {
      id: dbOrder.id,
      orderNumber: dbOrder.orderNumber,
      status: dbOrder.status,
      financialStatus: dbOrder.financialStatus,
      paymentMethod: latestPayment?.method || "CASH_ON_DELIVERY",
      placedAt: (dbOrder.placedAt || dbOrder.createdAt).toISOString(),
      createdAt: dbOrder.createdAt.toISOString(),
      shippingAddress: dbOrder.shippingAddress
        ? {
            fullName: dbOrder.shippingAddress.fullName,
            phone: dbOrder.shippingAddress.phone,
            line1: dbOrder.shippingAddress.line1,
            line2: dbOrder.shippingAddress.line2 || null,
            city: dbOrder.shippingAddress.city,
            district: dbOrder.shippingAddress.district,
            postcode: dbOrder.shippingAddress.postcode || null,
          }
        : null,
      items: dbOrder.items.map((i) => {
        const product = productMap.get(i.productId);
        const imgUrl = product?.images[0]?.mediaAsset?.publicUrl || product?.images[0]?.url || null;
        return {
          id: i.id,
          productId: i.productId,
          productName: i.productName,
          sku: i.sku || null,
          quantity: i.quantity,
          unitCost: Number(i.unitCost),
          sellingPrice: Number(i.unitPrice),
          lineTotal: Number(i.lineTotal),
          resellerProfit: Number(i.lineProfit),
          imageUrl: imgUrl,
        };
      }),
      subtotal: Number(dbOrder.subtotal),
      shippingTotal: Number(dbOrder.shippingTotal),
      discountTotal: Number(dbOrder.discountTotal),
      grandTotal: Number(dbOrder.grandTotal),
      resellerProfit: Number(dbOrder.resellerProfit),
      securityDeposit: Number(dbOrder.securityDeposit),
      depositRefund: Number(dbOrder.depositRefund),
      deliveryCost: Number(dbOrder.deliveryCost),
      courierTracking: latestTracking
        ? {
            courierName: latestTracking.courierName || null,
            trackingNumber: latestTracking.trackingNumber || null,
            status: latestTracking.status || null,
          }
        : null,
      depositProof: {
        status: dbOrder.depositProofStatus,
        remarks: dbOrder.depositProofRemarks,
        submittedAt: dbOrder.depositProofSubmittedAt ? dbOrder.depositProofSubmittedAt.toISOString() : null,
      },
    };

    return { success: true, order: orderData };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load order details.";
    return { success: false, error: message };
  }
}
