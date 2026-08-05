"use server";

import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { revalidatePath } from "next/cache";
import { Prisma, type CouponType } from "@prisma/client";

export interface AdminCouponRow {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minPurchase: number;
  usageLimit: number;
  usedCount: number;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
}

export interface AdminCouponInput {
  code: string;
  type: CouponType;
  value: number;
  minPurchase: number;
  usageLimit: number;
  expiresAt: string | null;
  active: boolean;
}

function mapCoupon(coupon: {
  id: string;
  code: string;
  type: CouponType;
  value: Prisma.Decimal;
  minSubtotal: Prisma.Decimal | null;
  usageLimit: number | null;
  usageCount: number;
  expiresAt: Date | null;
  isActive: boolean;
  createdAt: Date;
}): AdminCouponRow {
  return {
    id: coupon.id,
    code: coupon.code,
    type: coupon.type,
    value: Number(coupon.value),
    minPurchase: coupon.minSubtotal ? Number(coupon.minSubtotal) : 0,
    usageLimit: coupon.usageLimit ?? 0,
    usedCount: coupon.usageCount,
    expiresAt: coupon.expiresAt ? coupon.expiresAt.toISOString() : null,
    active: coupon.isActive,
    createdAt: coupon.createdAt.toISOString(),
  };
}

function handleActionError(error: unknown, fallbackMessage: string): { success: false; error: string } {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { success: false, error: "A coupon with this code already exists." };
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return { success: false, error: message };
}

export async function getAdminCouponsAction(): Promise<{
  success: boolean;
  coupons: AdminCouponRow[];
  error?: string;
}> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
    return { success: true, coupons: coupons.map(mapCoupon) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch coupons.";
    return { success: false, coupons: [], error: message };
  }
}

export async function createAdminCouponAction(
  input: AdminCouponInput,
): Promise<{ success: true; coupon: AdminCouponRow } | { success: false; error: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const coupon = await prisma.coupon.create({
      data: {
        code: input.code.trim().toUpperCase(),
        type: input.type,
        value: input.value,
        minSubtotal: input.minPurchase > 0 ? input.minPurchase : null,
        usageLimit: input.usageLimit > 0 ? input.usageLimit : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        isActive: input.active,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "COUPON_CREATED",
      targetType: "Coupon",
      targetId: coupon.id,
      remarks: coupon.code,
    });

    revalidatePath("/admin/coupons");
    return { success: true, coupon: mapCoupon(coupon) };
  } catch (error) {
    return handleActionError(error, "Failed to create coupon.");
  }
}

export async function updateAdminCouponAction(
  id: string,
  input: AdminCouponInput,
): Promise<{ success: true; coupon: AdminCouponRow } | { success: false; error: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        code: input.code.trim().toUpperCase(),
        type: input.type,
        value: input.value,
        minSubtotal: input.minPurchase > 0 ? input.minPurchase : null,
        usageLimit: input.usageLimit > 0 ? input.usageLimit : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        isActive: input.active,
      },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "COUPON_UPDATED",
      targetType: "Coupon",
      targetId: id,
      remarks: coupon.code,
    });

    revalidatePath("/admin/coupons");
    return { success: true, coupon: mapCoupon(coupon) };
  } catch (error) {
    return handleActionError(error, "Failed to update coupon.");
  }
}

export async function toggleAdminCouponAction(
  id: string,
  active: boolean,
): Promise<{ success: true; coupon: AdminCouponRow } | { success: false; error: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    const coupon = await prisma.coupon.update({
      where: { id },
      data: { isActive: active },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: active ? "COUPON_ACTIVATED" : "COUPON_DEACTIVATED",
      targetType: "Coupon",
      targetId: id,
      remarks: coupon.code,
    });

    revalidatePath("/admin/coupons");
    return { success: true, coupon: mapCoupon(coupon) };
  } catch (error) {
    return handleActionError(error, "Failed to update coupon status.");
  }
}

export async function deleteAdminCouponAction(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    // Coupon has no soft-delete column — deactivate instead so historical
    // Order.couponId references (a real FK) are never left dangling.
    const coupon = await prisma.coupon.update({
      where: { id },
      data: { isActive: false },
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "COUPON_DELETED",
      targetType: "Coupon",
      targetId: id,
      remarks: coupon.code,
    });

    revalidatePath("/admin/coupons");
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete coupon.";
    return { success: false, error: message };
  }
}
