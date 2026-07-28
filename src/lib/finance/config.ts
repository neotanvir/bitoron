import type { FinanceSettings } from "@/lib/database/models/finance";

const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  securityDepositPerOrder: 200,
  minWithdrawalAmount: 500,
  supportedWithdrawalMethods: ["bKash", "Nagad", "Rocket", "Bank"],
};

let currentSettings: FinanceSettings = { ...DEFAULT_FINANCE_SETTINGS };

/**
 * Get active configurable financial settings.
 */
export function getFinanceSettings(): Readonly<FinanceSettings> {
  return { ...currentSettings };
}

/**
 * Update configurable financial settings dynamically.
 */
export function updateFinanceSettings(
  newSettings: Partial<FinanceSettings>,
): Readonly<FinanceSettings> {
  currentSettings = {
    ...currentSettings,
    ...newSettings,
    supportedWithdrawalMethods:
      newSettings.supportedWithdrawalMethods ?? currentSettings.supportedWithdrawalMethods,
  };
  return { ...currentSettings };
}

/**
 * Reset financial settings back to defaults (primarily for testing).
 */
export function resetFinanceSettings(): Readonly<FinanceSettings> {
  currentSettings = { ...DEFAULT_FINANCE_SETTINGS };
  return { ...currentSettings };
}
