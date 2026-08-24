import "server-only";
import { PrismaSystemSettingRepository } from "@/lib/repositories/prisma";
import {
  THEME_SETTING_KEY,
  DEFAULT_THEME_CONFIG,
  normalizeHexColor,
  type ThemeConfig,
} from "./themeConfig";

export * from "./themeConfig";

const repository = new PrismaSystemSettingRepository();

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null;
}

/** Reads admin-configured theme settings from SystemSetting with strong fallback guarantees. */
export async function getThemeConfig(): Promise<ThemeConfig> {
  const setting = await repository.findByKey(THEME_SETTING_KEY);
  const stored = isObject(setting?.value) ? setting.value : {};

  return {
    primaryColor: normalizeHexColor(stored.primaryColor, DEFAULT_THEME_CONFIG.primaryColor),
    primaryHoverColor: normalizeHexColor(stored.primaryHoverColor, DEFAULT_THEME_CONFIG.primaryHoverColor),
    primaryLightColor: normalizeHexColor(stored.primaryLightColor, DEFAULT_THEME_CONFIG.primaryLightColor),
    secondaryColor: normalizeHexColor(stored.secondaryColor, DEFAULT_THEME_CONFIG.secondaryColor),
    accentColor: normalizeHexColor(stored.accentColor, DEFAULT_THEME_CONFIG.accentColor),
    heroBackgroundColor: normalizeHexColor(stored.heroBackgroundColor, DEFAULT_THEME_CONFIG.heroBackgroundColor),
    textOnPrimaryColor: normalizeHexColor(stored.textOnPrimaryColor, DEFAULT_THEME_CONFIG.textOnPrimaryColor),
  };
}

/** Same as `getThemeConfig`, plus last-updated timestamp for the admin UI. */
export async function getThemeConfigWithMeta(): Promise<{
  config: ThemeConfig;
  updatedAt: Date | null;
}> {
  const setting = await repository.findByKey(THEME_SETTING_KEY);
  const config = await getThemeConfig();
  return {
    config,
    updatedAt: setting?.updatedAt ?? null,
  };
}

/** Persists admin-configured theme settings after normalizing all HEX values. */
export async function setThemeConfig(config: ThemeConfig): Promise<ThemeConfig> {
  const normalized: ThemeConfig = {
    primaryColor: normalizeHexColor(config.primaryColor, DEFAULT_THEME_CONFIG.primaryColor),
    primaryHoverColor: normalizeHexColor(config.primaryHoverColor, DEFAULT_THEME_CONFIG.primaryHoverColor),
    primaryLightColor: normalizeHexColor(config.primaryLightColor, DEFAULT_THEME_CONFIG.primaryLightColor),
    secondaryColor: normalizeHexColor(config.secondaryColor, DEFAULT_THEME_CONFIG.secondaryColor),
    accentColor: normalizeHexColor(config.accentColor, DEFAULT_THEME_CONFIG.accentColor),
    heroBackgroundColor: normalizeHexColor(config.heroBackgroundColor, DEFAULT_THEME_CONFIG.heroBackgroundColor),
    textOnPrimaryColor: normalizeHexColor(config.textOnPrimaryColor, DEFAULT_THEME_CONFIG.textOnPrimaryColor),
  };

  await repository.setSetting(THEME_SETTING_KEY, normalized);
  return normalized;
}
