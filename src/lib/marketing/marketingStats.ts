import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";

export const MARKETING_STATS_SETTING_KEY = "site_marketing_stats";

export interface MarketingStatsConfig {
  resellersCount: string;
  productsCount: string;
  ordersDelivered: string;
  averageProfit: string;
  districts: string;
  payoutHours: string;
  deliveryDays: string;
}

/** Matches the currently published marketing copy — BTR-018.1A. */
export const DEFAULT_MARKETING_STATS_CONFIG: MarketingStatsConfig = {
  resellersCount: "10,000+",
  productsCount: "5,000+",
  ordersDelivered: "500,000+",
  averageProfit: "40%",
  districts: "64",
  payoutHours: "24",
  deliveryDays: "2-5 days",
};

const repository = new PrismaSystemSettingRepository();

function isMarketingStatsSetting(value: unknown): value is Partial<MarketingStatsConfig> {
  return typeof value === "object" && value !== null;
}

function readField(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function normalizeFromStored(stored: Partial<MarketingStatsConfig>): MarketingStatsConfig {
  return {
    resellersCount: readField(stored.resellersCount, DEFAULT_MARKETING_STATS_CONFIG.resellersCount),
    productsCount: readField(stored.productsCount, DEFAULT_MARKETING_STATS_CONFIG.productsCount),
    ordersDelivered: readField(stored.ordersDelivered, DEFAULT_MARKETING_STATS_CONFIG.ordersDelivered),
    averageProfit: readField(stored.averageProfit, DEFAULT_MARKETING_STATS_CONFIG.averageProfit),
    districts: readField(stored.districts, DEFAULT_MARKETING_STATS_CONFIG.districts),
    payoutHours: readField(stored.payoutHours, DEFAULT_MARKETING_STATS_CONFIG.payoutHours),
    deliveryDays: readField(stored.deliveryDays, DEFAULT_MARKETING_STATS_CONFIG.deliveryDays),
  };
}

/**
 * Reads the admin-configured public marketing statistics from `SystemSetting`.
 * Falls back to `DEFAULT_MARKETING_STATS_CONFIG` when the row is missing or
 * malformed — same fallback shape as every other CMS setting in this file's
 * family (deposit/profit-clearance/membership-pricing).
 */
export async function getMarketingStatsConfig(): Promise<MarketingStatsConfig> {
  const setting = await repository.findByKey(MARKETING_STATS_SETTING_KEY);
  const stored = isMarketingStatsSetting(setting?.value) ? setting.value : {};
  return normalizeFromStored(stored);
}

/** Same as above, plus when the setting was last saved (for the admin UI). */
export async function getMarketingStatsConfigWithMeta(): Promise<{
  config: MarketingStatsConfig;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(MARKETING_STATS_SETTING_KEY);
  const stored = isMarketingStatsSetting(setting?.value) ? setting.value : {};
  return {
    config: normalizeFromStored(stored),
    updatedAt: setting?.updatedAt ?? null,
  };
}

/** Persists the admin-edited marketing statistics. Who changed it is recorded via `AuditLogService` in the calling action. */
export async function setMarketingStatsConfig(
  config: MarketingStatsConfig,
): Promise<MarketingStatsConfig> {
  const normalized: MarketingStatsConfig = {
    resellersCount: config.resellersCount.trim(),
    productsCount: config.productsCount.trim(),
    ordersDelivered: config.ordersDelivered.trim(),
    averageProfit: config.averageProfit.trim(),
    districts: config.districts.trim(),
    payoutHours: config.payoutHours.trim(),
    deliveryDays: config.deliveryDays.trim(),
  };
  await repository.setSetting(
    MARKETING_STATS_SETTING_KEY,
    normalized,
    "Public marketing statistics (reseller count, product count, orders delivered, average profit, districts served, payout hours, delivery days) shown on marketing pages. Display-only strings — not live computed data, not wired to any frontend page yet.",
  );
  return normalized;
}
