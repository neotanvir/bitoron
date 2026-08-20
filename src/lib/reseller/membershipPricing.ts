import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

export const MEMBERSHIP_PRICING_SETTING_KEY = "reseller_membership_pricing";

export interface MembershipPricingConfig {
  starter: { price: number };
  premium: { price: number };
}

/** Matches the currently approved public prices — BTR-017. */
export const DEFAULT_MEMBERSHIP_PRICING_CONFIG: MembershipPricingConfig = {
  starter: { price: 1999 },
  premium: { price: 2999 },
};

const repository = new PrismaSystemSettingRepository();

function isPricingSetting(value: unknown): value is Partial<MembershipPricingConfig> {
  return typeof value === "object" && value !== null;
}

function readTierPrice(
  tier: unknown,
  fallback: number,
): number {
  if (typeof tier !== "object" || tier === null) return fallback;
  const price = (tier as { price?: unknown }).price;
  return typeof price === "number" && Number.isFinite(price) && price >= 0 ? price : fallback;
}

/**
 * Reads the admin-configured Starter/Premium membership prices from
 * `SystemSetting`. Falls back to `DEFAULT_MEMBERSHIP_PRICING_CONFIG` when the
 * row is missing or malformed — same fallback shape as the reseller deposit
 * and profit clearance settings. Display-only: never joined against
 * `subscriptionFee`/`subscriptionPlan` on existing `Reseller` rows.
 */
export async function getMembershipPricingConfig(): Promise<MembershipPricingConfig> {
  const setting = await repository.findByKey(MEMBERSHIP_PRICING_SETTING_KEY);
  const stored = isPricingSetting(setting?.value) ? setting.value : {};
  return {
    starter: { price: readTierPrice(stored.starter, DEFAULT_MEMBERSHIP_PRICING_CONFIG.starter.price) },
    premium: { price: readTierPrice(stored.premium, DEFAULT_MEMBERSHIP_PRICING_CONFIG.premium.price) },
  };
}

/** Same as above, plus when the setting was last saved (for the admin UI). */
export async function getMembershipPricingConfigWithMeta(): Promise<{
  config: MembershipPricingConfig;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(MEMBERSHIP_PRICING_SETTING_KEY);
  const stored = isPricingSetting(setting?.value) ? setting.value : {};
  return {
    config: {
      starter: { price: readTierPrice(stored.starter, DEFAULT_MEMBERSHIP_PRICING_CONFIG.starter.price) },
      premium: { price: readTierPrice(stored.premium, DEFAULT_MEMBERSHIP_PRICING_CONFIG.premium.price) },
    },
    updatedAt: setting?.updatedAt ?? null,
  };
}

/** Persists the admin-edited Starter/Premium prices. Who changed it is recorded via `AuditLogService` in the calling action. */
export async function setMembershipPricingConfig(
  config: MembershipPricingConfig,
): Promise<MembershipPricingConfig> {
  const normalized: MembershipPricingConfig = {
    starter: { price: Math.round(config.starter.price) },
    premium: { price: Math.round(config.premium.price) },
  };
  await repository.setSetting(
    MEMBERSHIP_PRICING_SETTING_KEY,
    normalized,
    "Public Starter/Premium reseller membership prices (BDT/year) shown on /become-a-reseller and /pricing. Display-only — does not affect existing reseller subscriptionFee records.",
  );
  return normalized;
}
