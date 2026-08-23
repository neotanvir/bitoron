import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";
import { DEFAULT_DELIVERY_CHARGES, DEFAULT_DELIVERY_CONFIG, type DeliveryCharges } from "./index";

export const DELIVERY_CHARGES_SETTING_KEY = "delivery_charges";

const repository = new PrismaSystemSettingRepository();

function isDeliveryCharges(value: unknown): value is Partial<DeliveryCharges> {
  return typeof value === "object" && value !== null;
}

/**
 * Reads the admin-configured delivery charges from `SystemSetting`. Falls
 * back to `DEFAULT_DELIVERY_CHARGES` per-field when the row is missing or a
 * field wasn't set yet — checkout and order creation always get a usable
 * value, never `undefined`.
 */
export async function getDeliveryCharges(): Promise<DeliveryCharges> {
  const setting = await repository.findByKey(DELIVERY_CHARGES_SETTING_KEY);
  const stored = isDeliveryCharges(setting?.value) ? setting.value : {};

  return {
    insideDhaka: Number(stored.insideDhaka ?? DEFAULT_DELIVERY_CHARGES.insideDhaka),
    dhakaPeripheral: Number(stored.dhakaPeripheral ?? DEFAULT_DELIVERY_CHARGES.dhakaPeripheral),
    outsideDhaka: Number(stored.outsideDhaka ?? DEFAULT_DELIVERY_CHARGES.outsideDhaka),
    sameDayAvailable: typeof stored.sameDayAvailable === "boolean" ? stored.sameDayAvailable : DEFAULT_DELIVERY_CONFIG.sameDayAvailable,
    sameDayEta: typeof stored.sameDayEta === "string" ? stored.sameDayEta : DEFAULT_DELIVERY_CONFIG.sameDayEta,
  };
}

/** Same as `getDeliveryCharges`, plus when the rates were last saved (for the admin UI). */
export async function getDeliveryChargesWithMeta(): Promise<{
  charges: DeliveryCharges;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(DELIVERY_CHARGES_SETTING_KEY);
  const stored = isDeliveryCharges(setting?.value) ? setting.value : {};

  return {
    charges: {
      insideDhaka: Number(stored.insideDhaka ?? DEFAULT_DELIVERY_CHARGES.insideDhaka),
      dhakaPeripheral: Number(stored.dhakaPeripheral ?? DEFAULT_DELIVERY_CHARGES.dhakaPeripheral),
      outsideDhaka: Number(stored.outsideDhaka ?? DEFAULT_DELIVERY_CHARGES.outsideDhaka),
      sameDayAvailable: typeof stored.sameDayAvailable === "boolean" ? stored.sameDayAvailable : DEFAULT_DELIVERY_CONFIG.sameDayAvailable,
      sameDayEta: typeof stored.sameDayEta === "string" ? stored.sameDayEta : DEFAULT_DELIVERY_CONFIG.sameDayEta,
    },
    updatedAt: setting?.updatedAt ?? null,
  };
}

/**
 * Persists admin-edited delivery charges as the single source of truth.
 * Who made the change is recorded separately via `AuditLogService`, matching
 * how every other admin-editable entity in this codebase is audited.
 */
export async function setDeliveryCharges(charges: DeliveryCharges): Promise<DeliveryCharges> {
  await repository.setSetting(
    DELIVERY_CHARGES_SETTING_KEY,
    charges,
    "Per-zone delivery fees (BDT) used by checkout and order creation.",
  );
  return charges;
}
