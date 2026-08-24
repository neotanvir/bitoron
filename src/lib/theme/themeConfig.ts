export const THEME_SETTING_KEY = "site_theme_config";

export interface ThemeConfig {
  primaryColor: string;
  primaryHoverColor: string;
  primaryLightColor: string;
  secondaryColor: string;
  accentColor: string;
  heroBackgroundColor: string;
  textOnPrimaryColor: string;
}

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  primaryColor: "#FD8C23",
  primaryHoverColor: "#E87916",
  primaryLightColor: "#FFF3E6",
  secondaryColor: "#4B5563",
  accentColor: "#FD8C23",
  heroBackgroundColor: "#FD8C23",
  textOnPrimaryColor: "#FFFFFF",
};

/** Validates whether a given string is a valid 3-digit or 6-digit hexadecimal color code. */
export function isValidHexColor(color: string): boolean {
  if (typeof color !== "string") return false;
  const trimmed = color.trim();
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(trimmed);
}

/** Normalizes valid HEX colors to 6-digit uppercase hex, or returns the fallback if invalid. */
export function normalizeHexColor(color: unknown, fallback: string): string {
  if (typeof color !== "string") return fallback;
  const trimmed = color.trim();
  if (!isValidHexColor(trimmed)) return fallback;
  if (trimmed.length === 4) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

/** Generates CSS custom properties string for server-side root layout injection. */
export function generateThemeCssVariables(config: ThemeConfig): string {
  return `
    :root {
      --color-primary: ${config.primaryColor};
      --color-primary-hover: ${config.primaryHoverColor};
      --color-primary-light: ${config.primaryLightColor};
      --color-secondary: ${config.secondaryColor};
      --color-accent: ${config.accentColor};
      --color-hero: ${config.heroBackgroundColor};
      --color-on-primary: ${config.textOnPrimaryColor};

      --color-primary-50: ${config.primaryLightColor};
      --color-primary-100: ${config.primaryLightColor};
      --color-primary-500: ${config.primaryColor};
      --color-primary-600: ${config.primaryHoverColor};
      --color-primary-700: ${config.primaryHoverColor};
      --color-accent-500: ${config.accentColor};
    }
  `.trim();
}
