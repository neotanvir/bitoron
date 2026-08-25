/**
 * Known business validation substrings that are intentional, human-friendly,
 * and safe to pass directly to the client UI.
 */
const SAFE_DOMAIN_PATTERNS = [
  "cart is empty",
  "invalid item quantity",
  "no longer available",
  "insufficient stock",
  "out of stock",
  "unavailable for purchase",
  "coupon",
  "payment method",
  "customer name",
  "shipping address",
  "account already exists",
  "selling price",
  "minimum selling price",
  "reseller account",
  "outstanding due",
  "password",
];

/**
 * Checks if an error is a Prisma database driver error via duck typing
 * to avoid pulling server-only / Prisma dependencies into client bundles.
 */
function isPrismaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = error.constructor?.name || "";
  const code = (error as { code?: unknown }).code;

  return (
    name.startsWith("PrismaClient") ||
    (typeof code === "string" && /^P\d{4}$/.test(code))
  );
}

/**
 * Sanitizes server action errors caught during order placement.
 * Domain validation errors with known safe business messages pass through verbatim.
 * Unexpected database driver errors (Prisma exceptions, SQL errors, connection timeouts)
 * are logged server-side and sanitized to a clean fallback message.
 */
export function sanitizeCheckoutError(
  error: unknown,
  fallbackMessage = "Failed to place order. Please try again.",
): string {
  if (!(error instanceof Error)) {
    return fallbackMessage;
  }

  const message = error.message;
  const prismaError = isPrismaError(error);

  const isPrismaDriverError =
    prismaError ||
    message.includes("prisma.") ||
    message.includes("PrismaClient") ||
    message.includes("Foreign key constraint") ||
    message.includes("Unique constraint") ||
    message.includes("Connection pool") ||
    message.includes("Transaction failed");

  if (isPrismaDriverError) {
    console.error("[Checkout Error Sanitizer] Suppressed internal database exception:", error);

    const code = (error as { code?: unknown }).code;
    if (code === "P2024") {
      return "Server is currently experiencing high load. Please try placing your order again in a moment.";
    }

    return fallbackMessage;
  }

  const lower = message.toLowerCase();
  const isSafeDomainMessage = SAFE_DOMAIN_PATTERNS.some((pattern) => lower.includes(pattern));

  if (isSafeDomainMessage) {
    return message;
  }

  // Unrecognized internal exception — log server-side and sanitize
  console.error("[Checkout Error Sanitizer] Suppressed unexpected internal exception:", error);
  return fallbackMessage;
}
