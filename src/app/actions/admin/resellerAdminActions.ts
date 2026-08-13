"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";
import { Prisma, type ResellerStatus } from "@prisma/client";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";
import { getDefaultResellerSecurityDeposit } from "@/lib/reseller/depositSettings";
import { normalizePhone } from "@/lib/auth/validation";
import { generateDeterministicResellerCode } from "@/lib/auth/AuthService";

/**
 * Creates a Wallet for a reseller inside an existing transaction, unless one
 * already exists. Idempotent — never creates a duplicate, never touches an
 * existing wallet's balances. The single place every ACTIVE-transition path
 * must call, so a reseller activated via any admin flow always ends up with
 * a wallet (previously only the quick "Activate" action did this).
 */
async function ensureResellerWallet(
  tx: Prisma.TransactionClient,
  reseller: { id: string; userId: string },
): Promise<void> {
  const existing = await tx.wallet.findUnique({ where: { resellerId: reseller.id } });
  if (existing) return;

  await tx.wallet.create({
    data: {
      userId: reseller.userId,
      resellerId: reseller.id,
      totalBalance: 0,
      heldBalance: 0,
      availableBalance: 0,
      outstandingDue: 0,
      currency: "BDT",
    },
  });
}

export interface AdminResellerListItem {
  id: string;
  userId: string;
  walletId: string | null;
  fullName: string;
  email: string;
  phone: string;
  storeName: string | null;
  storeSlug: string | null;
  resellerCode: string | null;
  status: ResellerStatus;
  verificationStatus: string | null;
  walletBalance: number;
  totalSales: number;
  totalEarnings: number;
  createdAt: string;
  approvedAt: string | null;

  // Subscription — admin bookkeeping only, not automated billing.
  subscriptionPlan: string | null;
  subscriptionFee: number | null;
  subscriptionPaymentStatus: string | null;
  subscriptionPaymentDate: string | null;
  subscriptionPaymentMethod: string | null;
  subscriptionPaymentReference: string | null;

  // Security deposit — securityDepositOverride is the raw stored value (null
  // = "Use Default"); resolvedSecurityDeposit/securityDepositStatus are
  // derived for display (never used to change the wallet ledger).
  securityDepositOverride: number | null;
  resolvedSecurityDeposit: number;
  securityDepositStatus: "FUNDED" | "BELOW_REQUIREMENT";
}

export interface CreateAdminResellerInput {
  fullName: string;
  email: string;
  phone: string;
  storeName?: string;
  resellerCode?: string;
  status?: ResellerStatus;
}

export interface UpdateAdminResellerInput {
  resellerId: string;
  fullName?: string;
  phone?: string;
  storeName?: string | null;
  resellerCode?: string | null;
  status?: ResellerStatus;
  verificationStatus?: string | null;
  bkashNumber?: string | null;
  nagadNumber?: string | null;
  bankAccountDetails?: string | null;

  // Subscription — admin bookkeeping only, not automated billing.
  subscriptionPlan?: string | null;
  subscriptionFee?: number | null;
  subscriptionPaymentStatus?: string | null;
  /** ISO date string, or null to clear. */
  subscriptionPaymentDate?: string | null;
  subscriptionPaymentMethod?: string | null;
  subscriptionPaymentReference?: string | null;

  /** Null = "Use Default"; a number sets a custom required deposit for this reseller. */
  securityDepositOverride?: number | null;
}

/**
 * Maps Prisma errors (such as P2002 unique constraint violations) to user-friendly messages.
 */
function handleActionError(error: unknown, fallbackMessage: string): { success: false; error: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = error.meta?.target;
      const targetStr = Array.isArray(target) ? target.join(",") : String(target || "");

      if (targetStr.includes("email")) {
        return { success: false, error: "Email already exists." };
      }
      if (targetStr.includes("phone") || targetStr.includes("referralNumber")) {
        return { success: false, error: "Phone number already exists." };
      }
      if (targetStr.includes("referralCode")) {
        return { success: false, error: "Referral code already exists." };
      }
      if (targetStr.includes("storeSlug")) {
        return { success: false, error: "Store URL already exists." };
      }
      return { success: false, error: "A record with these unique details already exists." };
    }
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { success: false, error: message };
}

/**
 * Fetches reseller list for Admin dashboard with optional search, status filter, and pagination.
 * Read-only — accessible by ADMIN, SUPER_ADMIN, and MANAGER (Phase 2C-A:
 * MANAGER's operational read-only slice). Every write action in this file
 * (create, update, status toggle, wallet provisioning) remains
 * ADMIN/SUPER_ADMIN-only below.
 */
export async function getAdminResellersAction(params?: {
  search?: string;
  status?: ResellerStatus | "";
}): Promise<{
  success: boolean;
  resellers: AdminResellerListItem[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN", "MANAGER"]);

    const query = params?.search?.trim().toLowerCase();

    const dbResellers = await prisma.reseller.findMany({
      where: {
        deletedAt: null,
        ...(params?.status ? { status: params.status } : {}),
        ...(query
          ? {
              OR: [
                { user: { name: { contains: query, mode: "insensitive" } } },
                { user: { email: { contains: query, mode: "insensitive" } } },
                { user: { phone: { contains: query, mode: "insensitive" } } },
                { storeName: { contains: query, mode: "insensitive" } },
                { referralCode: { contains: query, mode: "insensitive" } },
                { referralNumber: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        user: true,
        wallet: true,
        orders: {
          select: {
            grandTotal: true,
            resellerProfit: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // Resolved once, not per-reseller — every reseller without an override
    // shares this same default.
    const defaultDeposit = await getDefaultResellerSecurityDeposit();

    // Wallet balance must come from the same ledger projection /admin/wallets
    // uses — Wallet.availableBalance is not kept in sync with WalletTransaction
    // entries, so reading it directly here showed stale figures.
    const resellers: AdminResellerListItem[] = await Promise.all(
      dbResellers.map(async (r) => {
        const projection = await walletProjectionService.getProjectedBalance(r.userId);
        const totalSales = r.orders.reduce((sum, o) => sum + Number(o.grandTotal), 0);
        const totalEarnings = r.orders.reduce((sum, o) => sum + Number(o.resellerProfit), 0);

        const securityDepositOverride = r.securityDepositOverride != null ? Number(r.securityDepositOverride) : null;
        const resolvedSecurityDeposit = securityDepositOverride ?? defaultDeposit;

        return {
          id: r.id,
          userId: r.userId,
          walletId: r.wallet?.id ?? null,
          fullName: r.user.name || "Unnamed Reseller",
          email: r.user.email || "",
          phone: r.user.phone || "",
          storeName: r.storeName,
          storeSlug: r.storeSlug,
          resellerCode: r.referralCode || r.referralNumber || r.storeSlug || "UNASSIGNED",
          status: r.status,
          verificationStatus: r.verificationStatus,
          walletBalance: projection.availableBalance,
          totalSales,
          totalEarnings,
          createdAt: r.createdAt.toISOString(),
          approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
          subscriptionPlan: r.subscriptionPlan,
          subscriptionFee: r.subscriptionFee != null ? Number(r.subscriptionFee) : null,
          subscriptionPaymentStatus: r.subscriptionPaymentStatus,
          subscriptionPaymentDate: r.subscriptionPaymentDate ? r.subscriptionPaymentDate.toISOString() : null,
          subscriptionPaymentMethod: r.subscriptionPaymentMethod,
          subscriptionPaymentReference: r.subscriptionPaymentReference,
          securityDepositOverride,
          resolvedSecurityDeposit,
          securityDepositStatus: projection.totalBalance >= resolvedSecurityDeposit ? "FUNDED" : "BELOW_REQUIREMENT",
        };
      }),
    );

    return { success: true, resellers };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch admin resellers.";
    return { success: false, resellers: [], error: message };
  }
}

/**
 * Creates a new Reseller profile + User account + Wallet atomically within a single Prisma transaction.
 * Also handles promoting existing Users to Reseller role safely.
 */
export async function createAdminResellerAction(
  input: CreateAdminResellerInput,
): Promise<{ success: boolean; resellerId?: string; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (!input.email || !input.phone || !input.fullName) {
      return { success: false, error: "Full name, email, and phone number are required." };
    }

    const emailLower = input.email.trim().toLowerCase();
    // Normalized to the same canonical local form every other write path
    // uses, so the `phone` unique constraint catches the same real-world
    // number regardless of +880/880/0 prefix (see checkoutActions.ts).
    const phoneTrimmed = normalizePhone(input.phone.trim());

    // Resolved before the transaction starts, not inside it: this involves
    // its own (potentially multi-attempt) round-trips against `Reseller`,
    // and running it on `tx`'s connection was previously blowing past
    // Prisma's 5s interactive-transaction timeout on top of the
    // transaction's own work.
    const referralCode = input.resellerCode?.trim()
      ? input.resellerCode.trim().toUpperCase()
      : await generateDeterministicResellerCode({ fullName: input.fullName, email: input.email });

    const resellerId = await prisma.$transaction(async (tx) => {
      // 1. Check for existing User account
      const existingUser = await tx.user.findFirst({
        where: {
          OR: [{ email: emailLower }, { phone: phoneTrimmed }],
        },
      });

      let userId: string;

      if (!existingUser) {
        // Create new User account
        const createdUser = await tx.user.create({
          data: {
            name: input.fullName.trim(),
            email: emailLower,
            phone: phoneTrimmed,
            status: "ACTIVE",
          },
        });
        userId = createdUser.id;

        // Ensure RESELLER Role exists & assign to created User
        let resellerRole = await tx.role.findUnique({ where: { name: "RESELLER" } });
        if (!resellerRole) {
          resellerRole = await tx.role.create({
            data: { name: "RESELLER", description: "Reseller Partner" },
          });
        }
        await tx.userRole.create({
          data: {
            userId: createdUser.id,
            roleId: resellerRole.id,
          },
        });
      } else {
        userId = existingUser.id;

        // Verify user does not already have an active Reseller profile
        const existingProfile = await tx.reseller.findUnique({
          where: { userId: existingUser.id },
        });
        if (existingProfile) {
          throw new Error("Reseller profile already exists for this user account.");
        }

        // Ensure RESELLER Role is assigned to existing user
        let resellerRole = await tx.role.findUnique({ where: { name: "RESELLER" } });
        if (!resellerRole) {
          resellerRole = await tx.role.create({
            data: { name: "RESELLER", description: "Reseller Partner" },
          });
        }

        const existingRoleLink = await tx.userRole.findUnique({
          where: {
            userId_roleId: {
              userId: existingUser.id,
              roleId: resellerRole.id,
            },
          },
        });

        if (!existingRoleLink) {
          await tx.userRole.create({
            data: {
              userId: existingUser.id,
              roleId: resellerRole.id,
            },
          });
        }
      }

      // 2. Create Reseller Profile (referralCode already resolved above)
      const reseller = await tx.reseller.create({
        data: {
          userId,
          storeName: input.storeName?.trim() || `${input.fullName.trim()}'s Store`,
          referralCode,
          referralNumber: phoneTrimmed,
          status: input.status || "ACTIVE",
          verificationStatus: "APPROVED",
          approvedAt: new Date(),
          approvedBy: admin.id,
        },
      });

      // 3. Create Wallet
      await tx.wallet.create({
        data: {
          userId,
          resellerId: reseller.id,
          totalBalance: 0,
          heldBalance: 0,
          availableBalance: 0,
          outstandingDue: 0,
          currency: "BDT",
        },
      });

      // 4. Write Audit Log entry
      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "RESELLER_CREATED",
          entityType: "Reseller",
          entityId: reseller.id,
          details: {
            remarks: `Created reseller profile for ${input.fullName} (${input.email})`,
          },
        },
      });

      return reseller.id;
    });

    revalidatePath("/admin/resellers");
    return { success: true, resellerId };
  } catch (error) {
    return handleActionError(error, "Failed to create reseller.");
  }
}

/**
 * Updates reseller details & status from Admin panel.
 */
export async function updateAdminResellerAction(
  input: UpdateAdminResellerInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const reseller = await prisma.reseller.findUnique({
      where: { id: input.resellerId },
      include: { user: true },
    });

    if (!reseller) {
      return { success: false, error: "Reseller not found." };
    }

    // Normalized the same way an auto-generated code would be, so an
    // admin-typed code can't create a case-only duplicate of an existing
    // one (the DB's unique constraint on `referralCode` is case-sensitive).
    // `null` explicitly clears the code; `undefined` leaves it unchanged.
    const normalizedResellerCode =
      input.resellerCode === undefined
        ? undefined
        : input.resellerCode === null
          ? null
          : input.resellerCode.trim().toUpperCase() || null;

    if (normalizedResellerCode && normalizedResellerCode !== reseller.referralCode) {
      const duplicate = await prisma.reseller.findFirst({
        where: { referralCode: normalizedResellerCode, id: { not: input.resellerId } },
        select: { id: true },
      });
      if (duplicate) {
        return { success: false, error: "Referral code already in use." };
      }
    }

    await prisma.$transaction(async (tx) => {
      // Update linked user details if name/phone changed
      if (input.fullName || input.phone) {
        await tx.user.update({
          where: { id: reseller.userId },
          data: {
            name: input.fullName ? input.fullName.trim() : reseller.user.name,
            phone: input.phone ? normalizePhone(input.phone.trim()) : reseller.user.phone,
          },
        });
      }

      const updated = await tx.reseller.update({
        where: { id: input.resellerId },
        data: {
          storeName: input.storeName !== undefined ? input.storeName : reseller.storeName,
          referralCode: normalizedResellerCode !== undefined ? normalizedResellerCode : reseller.referralCode,
          status: input.status !== undefined ? input.status : reseller.status,
          verificationStatus: input.verificationStatus !== undefined ? input.verificationStatus : reseller.verificationStatus,
          bkashNumber: input.bkashNumber !== undefined ? input.bkashNumber : reseller.bkashNumber,
          nagadNumber: input.nagadNumber !== undefined ? input.nagadNumber : reseller.nagadNumber,
          bankAccountDetails: input.bankAccountDetails !== undefined ? input.bankAccountDetails : reseller.bankAccountDetails,
          subscriptionPlan: input.subscriptionPlan !== undefined ? input.subscriptionPlan : reseller.subscriptionPlan,
          subscriptionFee: input.subscriptionFee !== undefined ? input.subscriptionFee : reseller.subscriptionFee,
          subscriptionPaymentStatus:
            input.subscriptionPaymentStatus !== undefined ? input.subscriptionPaymentStatus : reseller.subscriptionPaymentStatus,
          subscriptionPaymentDate:
            input.subscriptionPaymentDate !== undefined
              ? input.subscriptionPaymentDate
                ? new Date(input.subscriptionPaymentDate)
                : null
              : reseller.subscriptionPaymentDate,
          subscriptionPaymentMethod:
            input.subscriptionPaymentMethod !== undefined ? input.subscriptionPaymentMethod : reseller.subscriptionPaymentMethod,
          subscriptionPaymentReference:
            input.subscriptionPaymentReference !== undefined
              ? input.subscriptionPaymentReference
              : reseller.subscriptionPaymentReference,
          securityDepositOverride:
            input.securityDepositOverride !== undefined ? input.securityDepositOverride : reseller.securityDepositOverride,
        },
      });

      // Same requirement as the quick "Activate Account" action — a reseller
      // that becomes ACTIVE via this edit form must end up with a wallet too,
      // not just the dedicated toggle action. ensureResellerWallet no-ops if
      // one already exists (e.g. an ACTIVE reseller whose other fields are
      // being edited here without a status change).
      if (updated.status === "ACTIVE") {
        await ensureResellerWallet(tx, updated);
      }

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: "RESELLER_UPDATED",
          entityType: "Reseller",
          entityId: input.resellerId,
          details: {
            remarks: `Updated reseller details for ${reseller.user.name}`,
          },
        },
      });
    });

    revalidatePath("/admin/resellers");
    revalidatePath("/reseller");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to update reseller.");
  }
}

/**
 * Toggles reseller status (e.g. ACTIVE -> SUSPENDED or PENDING -> ACTIVE).
 */
/**
 * Find-or-create the Wallet for a reseller. Covers resellers that were
 * activated before wallet auto-provisioning existed on the approve flow
 * (see toggleResellerStatusAction) — lets any already-approved reseller get
 * wallet functionality without needing to be re-approved.
 */
export async function ensureResellerWalletAction(
  resellerId: string,
): Promise<{ success: boolean; walletId?: string; error?: string }> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const walletId = await prisma.$transaction(async (tx) => {
      const reseller = await tx.reseller.findUnique({
        where: { id: resellerId },
        include: { wallet: true },
      });
      if (!reseller) {
        throw new Error("Reseller not found.");
      }
      if (reseller.wallet) {
        return reseller.wallet.id;
      }

      await ensureResellerWallet(tx, reseller);
      const created = await tx.wallet.findUniqueOrThrow({ where: { resellerId: reseller.id } });
      return created.id;
    });

    revalidatePath("/admin/resellers");
    return { success: true, walletId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to initialize wallet.";
    return { success: false, error: message };
  }
}

/**
 * Phase 2C-A safety fix B: suspending a reseller must also lock out their
 * underlying User account, not just the Reseller profile — otherwise a
 * suspended reseller keeps a live login and can still view their dashboard.
 * Reactivating a reseller whose User was suspended this way restores access.
 */
export async function toggleResellerStatusAction(
  resellerId: string,
  newStatus: ResellerStatus,
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    await prisma.$transaction(async (tx) => {
      const reseller = await tx.reseller.update({
        where: { id: resellerId },
        data: {
          status: newStatus,
          approvedAt: newStatus === "ACTIVE" ? new Date() : undefined,
          approvedBy: newStatus === "ACTIVE" ? admin.id : undefined,
        },
        include: { user: true, wallet: true },
      });

      // Every ACTIVE reseller needs a Wallet for balance/withdrawal features
      // to work. This used to only happen in createAdminResellerAction, so a
      // reseller activated here (rather than created ACTIVE) ended up with
      // no wallet at all — provision it now, lazily, so activation is always
      // sufficient on its own and never needs a separate "re-approve" step.
      if (newStatus === "ACTIVE") {
        await ensureResellerWallet(tx, reseller);
      }

      if (newStatus === "SUSPENDED") {
        await tx.user.update({ where: { id: reseller.userId }, data: { status: "SUSPENDED" } });
        await tx.session.deleteMany({ where: { userId: reseller.userId } });
      } else if (newStatus === "ACTIVE" && reseller.user.status === "SUSPENDED") {
        await tx.user.update({ where: { id: reseller.userId }, data: { status: "ACTIVE" } });
      }

      await tx.auditLog.create({
        data: {
          userId: admin.id,
          action: `RESELLER_STATUS_${newStatus}`,
          entityType: "Reseller",
          entityId: resellerId,
          details: {
            remarks: `Changed reseller status to ${newStatus} for ${reseller.user.name}`,
          },
        },
      });
    });

    revalidatePath("/admin/resellers");
    revalidatePath("/reseller");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to change reseller status.");
  }
}
