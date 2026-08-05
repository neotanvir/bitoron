"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { revalidatePath } from "next/cache";
import { Prisma, type ResellerStatus } from "@prisma/client";
import { randomBytes } from "crypto";
import { walletProjectionService } from "@/lib/finance/WalletProjectionService";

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
}

/**
 * Generate collision-resistant reseller referral code (e.g. BTR-A1B2C3).
 */
function generateResellerCode(): string {
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `BTR-${suffix}`;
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
    await requireRole(["ADMIN", "SUPER_ADMIN"]);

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

    // Wallet balance must come from the same ledger projection /admin/wallets
    // uses — Wallet.availableBalance is not kept in sync with WalletTransaction
    // entries, so reading it directly here showed stale figures.
    const resellers: AdminResellerListItem[] = await Promise.all(
      dbResellers.map(async (r) => {
        const projection = await walletProjectionService.getProjectedBalance(r.userId);
        const totalSales = r.orders.reduce((sum, o) => sum + Number(o.grandTotal), 0);
        const totalEarnings = r.orders.reduce((sum, o) => sum + Number(o.resellerProfit), 0);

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
    const phoneTrimmed = input.phone.trim();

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

      // 2. Generate collision-resistant code
      const referralCode = input.resellerCode?.trim().toUpperCase() || generateResellerCode();

      // 3. Create Reseller Profile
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

      // 4. Create Wallet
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

      // 5. Write Audit Log entry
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

    await prisma.$transaction(async (tx) => {
      // Update linked user details if name/phone changed
      if (input.fullName || input.phone) {
        await tx.user.update({
          where: { id: reseller.userId },
          data: {
            name: input.fullName ? input.fullName.trim() : reseller.user.name,
            phone: input.phone ? input.phone.trim() : reseller.user.phone,
          },
        });
      }

      await tx.reseller.update({
        where: { id: input.resellerId },
        data: {
          storeName: input.storeName !== undefined ? input.storeName : reseller.storeName,
          referralCode: input.resellerCode !== undefined ? input.resellerCode : reseller.referralCode,
          status: input.status !== undefined ? input.status : reseller.status,
          verificationStatus: input.verificationStatus !== undefined ? input.verificationStatus : reseller.verificationStatus,
          bkashNumber: input.bkashNumber !== undefined ? input.bkashNumber : reseller.bkashNumber,
          nagadNumber: input.nagadNumber !== undefined ? input.nagadNumber : reseller.nagadNumber,
          bankAccountDetails: input.bankAccountDetails !== undefined ? input.bankAccountDetails : reseller.bankAccountDetails,
        },
      });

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

      const wallet = await tx.wallet.create({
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
      return wallet.id;
    });

    revalidatePath("/admin/resellers");
    return { success: true, walletId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to initialize wallet.";
    return { success: false, error: message };
  }
}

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
      if (newStatus === "ACTIVE" && !reseller.wallet) {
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
