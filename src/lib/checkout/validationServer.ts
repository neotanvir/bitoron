import { optionalEmailError, phoneError } from "@/lib/auth/validation";
import type { PaymentMethod } from "@prisma/client";

export const VALID_PAYMENT_METHODS = [
  "COD",
  "SSLCOMMERZ",
  "STRIPE",
  "BKASH",
  "NAGAD",
  "WALLET",
] as const;

/** Validates that a submitted payment method matches an existing PaymentMethod enum value. */
export function isValidPaymentMethod(method: unknown): method is PaymentMethod {
  return typeof method === "string" && (VALID_PAYMENT_METHODS as readonly string[]).includes(method);
}

/**
 * Server-side validation for the storefront checkout submission (H1).
 *
 * The client form already validates these fields (`src/lib/checkout/validation.ts`),
 * but a server action is a public callable endpoint — client validation is UX,
 * never a guard. These rules mirror the client's so a legitimate customer never
 * sees a server rejection the form would have caught, while a tampered request
 * can no longer write garbage (empty names, non-BD phones, unbounded strings)
 * into `Address`/`User` or spin up guest accounts with junk phones.
 *
 * Field-level rules are deliberately reused from `@/lib/auth/validation`
 * (single source of truth for phone/email formats) instead of being duplicated
 * here; length caps are server-only hardening on top.
 */

const POSTCODE_PATTERN = /^\d{4}$/;

/** Generous caps — reject abuse-sized input without breaking real addresses. */
const MAX_NAME_LENGTH = 120;
const MAX_ADDRESS_LINE_LENGTH = 200;
const MAX_CITY_DISTRICT_LENGTH = 80;
const MAX_POSTCODE_LENGTH = 10;

export interface StorefrontShippingValidationInput {
  fullName?: string | null;
  phone?: string | null;
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  district?: string | null;
  postcode?: string | null;
  contactEmail?: string | null;
}

export interface StorefrontShippingValidationError {
  field: keyof StorefrontShippingValidationInput;
  error: string;
}

function lengthError(value: string, max: number, label: string): string | undefined {
  if (value.trim().length > max) {
    return `${label} must be ${max} characters or fewer.`;
  }
  return undefined;
}

/**
 * Validates the shipping/contact portion of a storefront order submission.
 * Returns the first violation, or null when the input is acceptable — the
 * checkout action surfaces a single user-facing error string, so the first
 * failure is enough to reject the request.
 */
export function validateStorefrontShipping(
  input: StorefrontShippingValidationInput,
): StorefrontShippingValidationError | null {
  const fullName = (input.fullName ?? "").trim();
  const line1 = (input.line1 ?? "").trim();
  const line2 = (input.line2 ?? "").trim();
  const city = (input.city ?? "").trim();
  const district = (input.district ?? "").trim();
  const postcode = (input.postcode ?? "").trim();
  const contactEmail = (input.contactEmail ?? "").trim();

  if (!fullName) return { field: "fullName", error: "Full name is required." };
  const fullNameLength = lengthError(fullName, MAX_NAME_LENGTH, "Full name");
  if (fullNameLength) return { field: "fullName", error: fullNameLength };

  const phone = phoneError(input.phone ?? "");
  if (phone) return { field: "phone", error: phone };

  if (!line1) return { field: "line1", error: "Address is required." };
  const line1Length = lengthError(line1, MAX_ADDRESS_LINE_LENGTH, "Address");
  if (line1Length) return { field: "line1", error: line1Length };

  const line2Length = lengthError(line2, MAX_ADDRESS_LINE_LENGTH, "Apartment, suite, etc.");
  if (line2Length) return { field: "line2", error: line2Length };

  if (!city) return { field: "city", error: "City is required." };
  const cityLength = lengthError(city, MAX_CITY_DISTRICT_LENGTH, "City");
  if (cityLength) return { field: "city", error: cityLength };

  if (!district) return { field: "district", error: "District is required." };
  const districtLength = lengthError(district, MAX_CITY_DISTRICT_LENGTH, "District");
  if (districtLength) return { field: "district", error: districtLength };

  // Postcode is optional — only its format/length is checked when provided
  // (same rule as the client form).
  if (postcode) {
    if (postcode.length > MAX_POSTCODE_LENGTH) {
      return { field: "postcode", error: `Postcode must be ${MAX_POSTCODE_LENGTH} characters or fewer.` };
    }
    if (!POSTCODE_PATTERN.test(postcode)) {
      return { field: "postcode", error: "Enter a valid 4-digit postcode." };
    }
  }

  const email = optionalEmailError(contactEmail);
  if (email) return { field: "contactEmail", error: email };

  return null;
}
