"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/serverAuth";
import { AuditLogService } from "@/lib/services/AuditLogService";
import { getDeliveryCharges, setDeliveryCharges } from "@/lib/delivery/settings";
import type { DeliveryCharges } from "@/lib/delivery";

export async function getDeliveryChargesAction(): Promise<
  { success: true; charges: DeliveryCharges } | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"]);
    const charges = await getDeliveryCharges();
    return { success: true, charges };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load delivery charges.";
    return { success: false, error: message };
  }
}

function isNonNegativeNumber(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

export async function updateDeliveryChargesAction(
  input: DeliveryCharges,
): Promise<{ success: true; charges: DeliveryCharges } | { success: false; error: string }> {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"]);

    if (
      !isNonNegativeNumber(input.insideDhaka) ||
      !isNonNegativeNumber(input.dhakaPeripheral) ||
      !isNonNegativeNumber(input.outsideDhaka)
    ) {
      return { success: false, error: "Delivery charges must be non-negative numbers." };
    }

    const charges = await setDeliveryCharges({
      insideDhaka: Math.round(input.insideDhaka),
      dhakaPeripheral: Math.round(input.dhakaPeripheral),
      outsideDhaka: Math.round(input.outsideDhaka),
    });

    await AuditLogService.logAction({
      actorId: admin.id,
      action: "DELIVERY_CHARGES_UPDATED",
      targetType: "SystemSetting",
      targetId: "delivery_charges",
      remarks: `Inside Dhaka: ${charges.insideDhaka}, Dhaka Peripheral: ${charges.dhakaPeripheral}, Outside Dhaka: ${charges.outsideDhaka}`,
    });

    revalidatePath("/admin/settings/delivery");
    revalidatePath("/admin/settings");
    revalidatePath("/checkout");

    return { success: true, charges };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update delivery charges.";
    return { success: false, error: message };
  }
}
