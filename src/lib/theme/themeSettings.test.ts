import assert from "node:assert";
import {
  DEFAULT_THEME_CONFIG,
  isValidHexColor,
  normalizeHexColor,
  generateThemeCssVariables,
  type ThemeConfig,
} from "./themeSettings";

export function runThemeUnitTests() {
  console.log("=== THEME & BRANDING SETTINGS REGRESSION TESTS ===");

  // 1. HEX Validation
  assert.strictEqual(isValidHexColor("#FD8C23"), true);
  assert.strictEqual(isValidHexColor("#fd8c23"), true);
  assert.strictEqual(isValidHexColor("#FFF"), true);
  assert.strictEqual(isValidHexColor("FD8C23"), false);
  assert.strictEqual(isValidHexColor("#FD8C2"), false);
  assert.strictEqual(isValidHexColor("url(javascript:alert(1))"), false);
  assert.strictEqual(isValidHexColor("rgba(253, 140, 35, 1)"), false);
  console.log("  ✅ PASS: 1. HEX color validation (strict 3 or 6 digit hex)");

  // 2. HEX Normalization
  assert.strictEqual(normalizeHexColor("#fd8c23", "#000000"), "#FD8C23");
  assert.strictEqual(normalizeHexColor("#abc", "#000000"), "#AABBCC");
  assert.strictEqual(normalizeHexColor("invalid", "#FD8C23"), "#FD8C23");
  assert.strictEqual(normalizeHexColor(null, "#FD8C23"), "#FD8C23");
  console.log("  ✅ PASS: 2. HEX color normalization and fallback handling");

  // 3. Default Theme Configuration
  assert.strictEqual(DEFAULT_THEME_CONFIG.primaryColor, "#FD8C23");
  assert.strictEqual(DEFAULT_THEME_CONFIG.primaryHoverColor, "#E87916");
  assert.strictEqual(DEFAULT_THEME_CONFIG.primaryLightColor, "#FFF3E6");
  assert.strictEqual(DEFAULT_THEME_CONFIG.heroBackgroundColor, "#FD8C23");
  console.log("  ✅ PASS: 3. Default primary brand color (#FD8C23)");

  // 4. CSS Variable Generation
  const customConfig: ThemeConfig = {
    primaryColor: "#0055FF",
    primaryHoverColor: "#0044CC",
    primaryLightColor: "#E6F0FF",
    secondaryColor: "#1F2937",
    accentColor: "#FF0055",
    heroBackgroundColor: "#0055FF",
    textOnPrimaryColor: "#FFFFFF",
  };

  const cssVars = generateThemeCssVariables(customConfig);
  assert.strictEqual(cssVars.includes("--color-primary: #0055FF;"), true);
  assert.strictEqual(cssVars.includes("--color-primary-hover: #0044CC;"), true);
  assert.strictEqual(cssVars.includes("--color-primary-500: #0055FF;"), true);
  console.log("  ✅ PASS: 4. CSS variable generation for server-side root layout");

  console.log("✅ ALL THEME & BRANDING TESTS PASSED!\n");
}
