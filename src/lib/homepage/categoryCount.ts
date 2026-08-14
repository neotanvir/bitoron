/**
 * Normalizes item count within valid range [4, 12].
 */
export function normalizeCategoryCount(count: unknown): number {
  const num = typeof count === "number" ? Math.round(count) : Number(count);
  if (Number.isFinite(num) && num >= 4 && num <= 12) {
    return num;
  }
  return 8;
}
