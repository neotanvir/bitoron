"use server";

import { prisma } from "@/lib/prisma";
import { requireRole, tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";
import { isResellerVisibleRole } from "@/lib/auth/resellerRoles";

export interface ResellerProfileData {
  id: string;
  userId: string;
  storeName: string | null;
  storeSlug: string | null;
  storeLogoUrl: string | null;
  storeBannerUrl: string | null;
  storeDescription: string | null;
  status: string;
  verificationStatus: string | null;
  referralNumber: string | null;
  referralCode: string | null;
  tier: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  district: string | null;
  address: string | null;
  whatsappNumber: string | null;
  facebookProfile: string | null;
  bkashNumber: string | null;
  nagadNumber: string | null;
  bankAccountDetails: string | null;
  subscriptionPlan: string | null;
  subscriptionFee: number | null;
  subscriptionPaymentStatus: string | null;
  subscriptionPaymentDate: string | null;
  subscriptionPaymentMethod: string | null;
  subscriptionPaymentReference: string | null;
  securityDepositOverride: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateResellerProfileInput {
  storeName?: string | null;
  storeSlug?: string | null;
  storeLogoUrl?: string | null;
  storeBannerUrl?: string | null;
  storeDescription?: string | null;
  whatsappNumber?: string | null;
  facebookProfile?: string | null;
  district?: string | null;
  address?: string | null;
  bkashNumber?: string | null;
  nagadNumber?: string | null;
  bankAccountDetails?: string | null;
}

/**
  * Strictly fetches the authenticated reseller's own profile from Prisma.
  * Ensures zero cross-tenant data leakage. Returns null if no reseller record exists.
  */
export async function getCurrentResellerProfileAction(): Promise<{
  success: boolean;
  reseller: ResellerProfileData | null;
  error?: string;
}> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const record = await prisma.reseller.findUnique({
      where: { userId: user.id },
    });

    if (!record) {
      return { success: true, reseller: null };
    }

    return {
      success: true,
      reseller: {
        ...record,
        dateOfBirth: record.dateOfBirth ? record.dateOfBirth.toISOString() : null,
        createdAt: record.createdAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
        // Prisma Decimal fields aren't plain-serializable across the
        // server/client action boundary — convert explicitly, same as every
        // other money field returned to a client component.
        subscriptionFee: record.subscriptionFee != null ? Number(record.subscriptionFee) : null,
        subscriptionPaymentDate: record.subscriptionPaymentDate ? record.subscriptionPaymentDate.toISOString() : null,
        securityDepositOverride: record.securityDepositOverride != null ? Number(record.securityDepositOverride) : null,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch reseller profile.";
    return { success: false, reseller: null, error: message };
  }
}

/**
  * Updates the authenticated reseller's profile fields.
  * Strictly scoped to where: { userId: user.id }.
  */
export async function updateResellerProfileAction(
  input: UpdateResellerProfileInput,
): Promise<{ success: boolean; reseller?: ResellerProfileData; error?: string }> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const existing = await prisma.reseller.findUnique({
      where: { userId: user.id },
    });

    if (!existing) {
      return { success: false, error: "No reseller profile found for current user." };
    }

    if (existing.status !== "ACTIVE") {
      return {
        success: false,
        error: `Your reseller account is currently ${existing.status} and cannot update its profile.`,
      };
    }

    const updated = await prisma.reseller.update({
      where: { userId: user.id },
      data: {
        storeName: input.storeName !== undefined ? input.storeName : existing.storeName,
        storeSlug: input.storeSlug !== undefined ? input.storeSlug : existing.storeSlug,
        storeLogoUrl: input.storeLogoUrl !== undefined ? input.storeLogoUrl : existing.storeLogoUrl,
        storeBannerUrl: input.storeBannerUrl !== undefined ? input.storeBannerUrl : existing.storeBannerUrl,
        storeDescription: input.storeDescription !== undefined ? input.storeDescription : existing.storeDescription,
        whatsappNumber: input.whatsappNumber !== undefined ? input.whatsappNumber : existing.whatsappNumber,
        facebookProfile: input.facebookProfile !== undefined ? input.facebookProfile : existing.facebookProfile,
        district: input.district !== undefined ? input.district : existing.district,
        address: input.address !== undefined ? input.address : existing.address,
        bkashNumber: input.bkashNumber !== undefined ? input.bkashNumber : existing.bkashNumber,
        nagadNumber: input.nagadNumber !== undefined ? input.nagadNumber : existing.nagadNumber,
        bankAccountDetails: input.bankAccountDetails !== undefined ? input.bankAccountDetails : existing.bankAccountDetails,
      },
    });

    revalidatePath("/reseller");
    revalidatePath("/admin/resellers");

    return {
      success: true,
      reseller: {
        ...updated,
        dateOfBirth: updated.dateOfBirth ? updated.dateOfBirth.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        subscriptionFee: updated.subscriptionFee != null ? Number(updated.subscriptionFee) : null,
        subscriptionPaymentDate: updated.subscriptionPaymentDate ? updated.subscriptionPaymentDate.toISOString() : null,
        securityDepositOverride: updated.securityDepositOverride != null ? Number(updated.securityDepositOverride) : null,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update reseller profile.";
    return { success: false, error: message };
  }
}

/**
  * Dynamic storefront lookup for reseller attribution by referral code, phone number, or store slug.
  */
export async function lookupResellerByCodeAction(
  code: string,
): Promise<{
  success: boolean;
  reseller?: {
    id: string;
    storeName: string | null;
    referralCode: string | null;
    referralNumber: string | null;
    storeSlug: string | null;
    storeLogoUrl: string | null;
  } | null;
  error?: string;
}> {
  try {
    if (!code || !code.trim()) {
      return { success: true, reseller: null };
    }

    const trimmed = code.trim();
    const record = await prisma.reseller.findFirst({
      where: {
        OR: [
          { referralCode: { equals: trimmed, mode: "insensitive" } },
          { referralNumber: { equals: trimmed, mode: "insensitive" } },
          { storeSlug: { equals: trimmed, mode: "insensitive" } },
        ],
        status: "ACTIVE",
      },
      select: {
        id: true,
        storeName: true,
        referralCode: true,
        referralNumber: true,
        storeSlug: true,
        storeLogoUrl: true,
      },
    });

    return { success: true, reseller: record };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to lookup reseller.";
    return { success: false, reseller: null, error: message };
  }
}

import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { resolveResellerSecurityDeposit } from "@/lib/reseller/depositSettings";

export interface ResellerDashboardData {
  hasResellerProfile: boolean;
  reseller: (ResellerProfileData & { fullName: string; email: string }) | null;
  wallet: {
    totalBalance: number;
    heldBalance: number;
    availableBalance: number;
    outstandingDue: number;
    totalWithdrawn: number;
    currency: string;
    /** Reseller profit accrued on delivered orders but still inside its clearance window — real, but never withdrawable until released or approved for early settlement. */
    pendingProfit: number;
    /** Reseller profit currently locked in an active early settlement request awaiting admin review. */
    requestedPendingProfit: number;
    /** Reseller profit inside clearance window available for early settlement request. */
    withdrawablePendingProfit: number;
    /** Total reseller profit ever accrued (pending + released), unaffected by later withdrawals — "how much I've earned, ever." */
    lifetimeEarnings: number;
  } | null;
  /** Whether the reseller's own wallet currently meets their required security deposit — same figure the checkout success page shows. */
  depositStatus: "PENDING" | "VERIFIED";
  requiredSecurityDeposit: number;
  orders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    /** First item's product name; "<name> + N more" when the order has multiple line items. */
    productSummary: string;
    status: string;
    financialStatus: string;
    grandTotal: number;
    resellerProfit: number;
    depositProofStatus: "NOT_REQUIRED" | "PENDING_SUBMISSION" | "SUBMITTED" | "VERIFIED" | "REJECTED";
    depositProofUrl: string | null;
    depositProofRemarks: string | null;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    amount: number;
    paymentMethod: string;
    accountNumber: string;
    status: string;
    createdAt: string;
    processedAt: string | null;
  }>;
}

/**
 * Loads real reseller dashboard data from Prisma & WalletProjectionService for the authenticated user.
 * Strictly scoped to session.user.id with no mock fallbacks.
 */
export async function getResellerDashboardDataAction(): Promise<{
  success: boolean;
  data: ResellerDashboardData | null;
  error?: string;
}> {
  try {
    const user = await requireRole(["RESELLER", "ADMIN", "SUPER_ADMIN"]);

    const record = await prisma.reseller.findUnique({
      where: { userId: user.id },
      include: { user: true },
    });

    if (!record) {
      return {
        success: true,
        data: {
          hasResellerProfile: false,
          reseller: null,
          wallet: null,
          depositStatus: "PENDING",
          requiredSecurityDeposit: 0,
          orders: [],
          withdrawals: [],
        },
      };
    }

    const walletProjection = await walletProjectionService.getProjectedBalance(user.id);
    const requiredSecurityDeposit = await resolveResellerSecurityDeposit(
      record.securityDepositOverride != null ? Number(record.securityDepositOverride) : null,
    );
    const depositStatus: "PENDING" | "VERIFIED" =
      walletProjection.totalBalance >= requiredSecurityDeposit ? "VERIFIED" : "PENDING";

    const paidRequests = await prisma.withdrawalRequest.findMany({
      where: { wallet: { userId: user.id }, status: "Paid" },
    });
    const totalWithdrawn = paidRequests.reduce((sum, r) => sum + Number(r.amount), 0);

    const dbOrders = await prisma.order.findMany({
      where: { resellerId: record.id },
      orderBy: { createdAt: "desc" },
      include: { user: true, shippingAddress: true, items: { select: { productName: true } } },
    });

    const orders = dbOrders.map((o) => {
      const [firstItem, ...rest] = o.items;
      const productSummary = firstItem
        ? rest.length > 0
          ? `${firstItem.productName} + ${rest.length} more`
          : firstItem.productName
        : "—";
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.shippingAddress?.fullName || o.user?.name || "Customer",
        productSummary,
        status: o.status,
        financialStatus: o.financialStatus,
        grandTotal: Number(o.grandTotal),
        resellerProfit: Number(o.resellerProfit),
        depositProofStatus: o.depositProofStatus,
        depositProofUrl: o.depositProofUrl,
        depositProofRemarks: o.depositProofRemarks,
        createdAt: o.createdAt.toISOString(),
      };
    });

    const dbWithdrawals = await prisma.withdrawalRequest.findMany({
      where: { wallet: { userId: user.id } },
      orderBy: { createdAt: "desc" },
    });

    const withdrawals = dbWithdrawals.map((w) => ({
      id: w.id,
      amount: Number(w.amount),
      paymentMethod: w.paymentMethod,
      accountNumber: w.accountNumber,
      status: w.status,
      createdAt: w.createdAt.toISOString(),
      processedAt: w.processedAt ? w.processedAt.toISOString() : null,
    }));

    return {
      success: true,
      data: {
        hasResellerProfile: true,
        reseller: {
          ...record,
          fullName: record.user.name || "Reseller Partner",
          email: record.user.email || "",
          dateOfBirth: record.dateOfBirth ? record.dateOfBirth.toISOString() : null,
          createdAt: record.createdAt.toISOString(),
          updatedAt: record.updatedAt.toISOString(),
          // Prisma Decimal fields aren't plain-serializable across the
          // server/client action boundary — convert explicitly.
          subscriptionFee: record.subscriptionFee != null ? Number(record.subscriptionFee) : null,
          subscriptionPaymentDate: record.subscriptionPaymentDate ? record.subscriptionPaymentDate.toISOString() : null,
          securityDepositOverride: record.securityDepositOverride != null ? Number(record.securityDepositOverride) : null,
        },
        wallet: {
          totalBalance: walletProjection.totalBalance,
          heldBalance: walletProjection.heldBalance,
          availableBalance: walletProjection.availableBalance,
          outstandingDue: walletProjection.outstandingDue,
          totalWithdrawn,
          currency: walletProjection.currency,
          pendingProfit: walletProjection.pendingProfit,
          requestedPendingProfit: walletProjection.requestedPendingProfit,
          withdrawablePendingProfit: walletProjection.withdrawablePendingProfit,
          lifetimeEarnings: walletProjection.lifetimeEarnings,
        },
        depositStatus,
        requiredSecurityDeposit,
        orders,
        withdrawals,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load reseller dashboard data.";
    return { success: false, data: null, error: message };
  }
}

export interface ResellerCheckoutStatus {
  isReseller: boolean;
  requiredSecurityDeposit: number;
  currentBalance: number;
  isFunded: boolean;
}

/**
 * Tells the checkout success page whether the session that just completed
 * a storefront purchase belongs to a reseller, and if so, their required
 * security deposit and current standing. Read-only — never touches the
 * wallet ledger. Returns `isReseller: false` for guests/customers with no
 * error, so the success page can call this unconditionally.
 */
export async function getResellerCheckoutStatusAction(): Promise<ResellerCheckoutStatus> {
  const notReseller: ResellerCheckoutStatus = {
    isReseller: false,
    requiredSecurityDeposit: 0,
    currentBalance: 0,
    isFunded: false,
  };

  try {
    const identity = await tryGetAuthenticatedUser();
    if (!identity || !isResellerVisibleRole(identity.roles)) {
      return notReseller;
    }

    const reseller = await prisma.reseller.findUnique({
      where: { userId: identity.id },
      select: { securityDepositOverride: true },
    });
    if (!reseller) {
      return notReseller;
    }

    const [requiredSecurityDeposit, projection] = await Promise.all([
      resolveResellerSecurityDeposit(
        reseller.securityDepositOverride != null ? Number(reseller.securityDepositOverride) : null,
      ),
      walletProjectionService.getProjectedBalance(identity.id),
    ]);

    return {
      isReseller: true,
      requiredSecurityDeposit,
      currentBalance: projection.totalBalance,
      isFunded: projection.totalBalance >= requiredSecurityDeposit,
    };
  } catch {
    return notReseller;
  }
}
