import type { ContactInfo, FieldErrors, ShippingAddress } from "./types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Bangladeshi mobile number: 11 digits starting 013–019 (optionally +880). */
const BD_PHONE_PATTERN = /^(?:\+?880|0)1[3-9]\d{8}$/;
const POSTCODE_PATTERN = /^\d{4}$/;

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

export function validateContact(contact: ContactInfo): FieldErrors<ContactInfo> {
  const errors: FieldErrors<ContactInfo> = {};

  if (isBlank(contact.fullName)) {
    errors.fullName = "Full name is required.";
  }
  if (isBlank(contact.email)) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(contact.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  if (isBlank(contact.phone)) {
    errors.phone = "Phone number is required.";
  } else if (!BD_PHONE_PATTERN.test(contact.phone.replace(/[\s-]/g, ""))) {
    errors.phone = "Enter a valid Bangladeshi mobile number.";
  }

  return errors;
}

export function validateAddress(address: ShippingAddress): FieldErrors<ShippingAddress> {
  const errors: FieldErrors<ShippingAddress> = {};

  if (isBlank(address.line1)) {
    errors.line1 = "Address is required.";
  }
  if (isBlank(address.city)) {
    errors.city = "City is required.";
  }
  if (isBlank(address.district)) {
    errors.district = "District is required.";
  }
  if (isBlank(address.postcode)) {
    errors.postcode = "Postcode is required.";
  } else if (!POSTCODE_PATTERN.test(address.postcode.trim())) {
    errors.postcode = "Enter a valid 4-digit postcode.";
  }

  return errors;
}

/** True when an error map has no entries. */
export function hasNoErrors<T>(errors: FieldErrors<T>): boolean {
  return Object.keys(errors).length === 0;
}

export interface InformationStepValidation {
  contact: FieldErrors<ContactInfo>;
  address: FieldErrors<ShippingAddress>;
  valid: boolean;
}

/** Validates the combined contact + shipping step. */
export function validateInformationStep(
  contact: ContactInfo,
  address: ShippingAddress,
): InformationStepValidation {
  const contactErrors = validateContact(contact);
  const addressErrors = validateAddress(address);
  return {
    contact: contactErrors,
    address: addressErrors,
    valid: hasNoErrors(contactErrors) && hasNoErrors(addressErrors),
  };
}
