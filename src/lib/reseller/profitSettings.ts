import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

export const RESELLER_PROFIT_CLEARANCE_SETTING_KEY = "reseller_profit_clearance_days";

/** Days a reseller's accrued profit stays PENDING after delivery before an admin can release it to available balance. */
export const DEFAULT_RESELLER_PROFIT_CLEARANCE_DAYS = 7;

const repository = new PrismaSystemSettingRepository();

function isClearanceSetting(value: unknown): value is { days?: unknown } {
  return typeof value === "object" && value !== null;
}

/**
 * Reads the admin-configured profit clearance window from `SystemSetting`.
 * Falls back to `DEFAULT_RESELLER_PROFIT_CLEARANCE_DAYS` when the row is
 * missing — same fallback shape as the reseller security deposit setting.
 */
export async function getResellerProfitClearanceDays(): Promise<number> {
  const setting = await repository.findByKey(RESELLER_PROFIT_CLEARANCE_SETTING_KEY);
  const stored = isClearanceSetting(setting?.value) ? setting.value : {};
  return Number(stored.days ?? DEFAULT_RESELLER_PROFIT_CLEARANCE_DAYS);
}

/** Same as above, plus when the setting was last saved (for the admin UI). */
export async function getResellerProfitClearanceDaysWithMeta(): Promise<{
  days: number;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(RESELLER_PROFIT_CLEARANCE_SETTING_KEY);
  const stored = isClearanceSetting(setting?.value) ? setting.value : {};
  return {
    days: Number(stored.days ?? DEFAULT_RESELLER_PROFIT_CLEARANCE_DAYS),
    updatedAt: setting?.updatedAt ?? null,
  };
}

/** Persists the admin-edited clearance window. Who changed it is recorded via `AuditLogService` in the calling action, matching the deposit/delivery settings pattern. */
export async function setResellerProfitClearanceDays(days: number): Promise<number> {
  await repository.setSetting(
    RESELLER_PROFIT_CLEARANCE_SETTING_KEY,
    { days },
    "Days a reseller's accrued profit stays pending after delivery before it can be released to their available balance.",
  );
  return days;
}
