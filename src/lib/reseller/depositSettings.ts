import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

export const RESELLER_DEPOSIT_SETTING_KEY = "reseller_default_security_deposit";

/** Matches the example in the spec — admin can change this at any time via /admin/settings/resellers. */
export const DEFAULT_RESELLER_SECURITY_DEPOSIT = 200;

const repository = new PrismaSystemSettingRepository();

function isDepositSetting(value: unknown): value is { amount?: unknown } {
  return typeof value === "object" && value !== null;
}

/**
 * Reads the admin-configured default reseller security deposit from
 * `SystemSetting`. Falls back to `DEFAULT_RESELLER_SECURITY_DEPOSIT` when the
 * row is missing — same fallback shape as `getDeliveryCharges`.
 */
export async function getDefaultResellerSecurityDeposit(): Promise<number> {
  const setting = await repository.findByKey(RESELLER_DEPOSIT_SETTING_KEY);
  const stored = isDepositSetting(setting?.value) ? setting.value : {};
  return Number(stored.amount ?? DEFAULT_RESELLER_SECURITY_DEPOSIT);
}

/** Same as above, plus when the amount was last saved (for the admin UI). */
export async function getDefaultResellerSecurityDepositWithMeta(): Promise<{
  amount: number;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(RESELLER_DEPOSIT_SETTING_KEY);
  const stored = isDepositSetting(setting?.value) ? setting.value : {};
  return {
    amount: Number(stored.amount ?? DEFAULT_RESELLER_SECURITY_DEPOSIT),
    updatedAt: setting?.updatedAt ?? null,
  };
}

/** Persists the admin-edited default. Who changed it is recorded via `AuditLogService`, matching delivery charges. */
export async function setDefaultResellerSecurityDeposit(amount: number): Promise<number> {
  await repository.setSetting(
    RESELLER_DEPOSIT_SETTING_KEY,
    { amount },
    "Default required security deposit balance (BDT) for resellers without an individual override.",
  );
  return amount;
}

/**
 * Resolves the security deposit a given reseller is required to maintain:
 * their own override first, the admin-wide default otherwise. Read-only —
 * this is a display/status figure, never used to compute the per-order
 * wallet hold in WalletService (that remains `securityDepositPerOrder`,
 * untouched by this feature).
 */
export async function resolveResellerSecurityDeposit(
  securityDepositOverride: number | null | undefined,
): Promise<number> {
  if (securityDepositOverride != null) return Number(securityDepositOverride);
  return getDefaultResellerSecurityDeposit();
}
