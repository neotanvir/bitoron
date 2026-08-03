"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";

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
  } | null;
  orders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    status: string;
    financialStatus: string;
    grandTotal: number;
    resellerProfit: number;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    amount: number;
    paymentMethod: string;
    accountNumber: string;
    status: string;
    createdAt: string;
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
          orders: [],
          withdrawals: [],
        },
      };
    }

    const walletProjection = await walletProjectionService.getProjectedBalance(user.id);

    const paidRequests = await prisma.withdrawalRequest.findMany({
      where: { wallet: { userId: user.id }, status: "Paid" },
    });
    const totalWithdrawn = paidRequests.reduce((sum, r) => sum + Number(r.amount), 0);

    const dbOrders = await prisma.order.findMany({
      where: { resellerId: record.id },
      orderBy: { createdAt: "desc" },
      include: { user: true, shippingAddress: true },
    });

    const orders = dbOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.shippingAddress?.fullName || o.user?.name || "Customer",
      status: o.status,
      financialStatus: o.financialStatus,
      grandTotal: Number(o.grandTotal),
      resellerProfit: Number(o.resellerProfit),
      createdAt: o.createdAt.toISOString(),
    }));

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
        },
        wallet: {
          totalBalance: walletProjection.totalBalance,
          heldBalance: walletProjection.heldBalance,
          availableBalance: walletProjection.availableBalance,
          outstandingDue: walletProjection.outstandingDue,
          totalWithdrawn,
          currency: walletProjection.currency,
        },
        orders,
        withdrawals,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load reseller dashboard data.";
    return { success: false, data: null, error: message };
  }
}
