import type {
  FieldErrors,
  ForgotPasswordInput,
  LoginCredentials,
  RegisterInput,
  ResetPasswordInput,
} from "./types";

export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// --- Reusable field-level rules -------------------------------------------

export function emailError(value: string): string | undefined {
  if (!value.trim()) return "Email is required.";
  if (!EMAIL_PATTERN.test(value.trim())) return "Enter a valid email address.";
  return undefined;
}

export function passwordError(value: string): string | undefined {
  if (!value) return "Password is required.";
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  return undefined;
}

export function requiredError(value: string, label: string): string | undefined {
  return value.trim() ? undefined : `${label} is required.`;
}

// Bangladeshi mobile numbers: optional +880/880/0 prefix, then 1[3-9] + 8 digits.
const PHONE_PATTERN = /^(?:\+?880|0)1[3-9]\d{8}$/;

export function phoneError(value: string): string | undefined {
  const normalized = value.replace(/[\s-]/g, "").trim();
  if (!normalized) return "Phone number is required.";
  if (!PHONE_PATTERN.test(normalized)) return "Enter a valid phone number (e.g. 01712345678).";
  return undefined;
}

export function matchError(value: string, other: string): string | undefined {
  if (!value) return "Please confirm your password.";
  return value === other ? undefined : "Passwords do not match.";
}

/** True when an error map has no entries. */
export function hasNoErrors<T>(errors: FieldErrors<T>): boolean {
  return Object.keys(errors).length === 0;
}

// --- Form-level schemas ----------------------------------------------------

export function validateLogin(values: LoginCredentials): FieldErrors<LoginCredentials> {
  const errors: FieldErrors<LoginCredentials> = {};
  const email = emailError(values.email);
  if (email) errors.email = email;
  // Login only requires a non-empty password (existing passwords may predate rules).
  if (!values.password) errors.password = "Password is required.";
  return errors;
}

export function validateRegister(values: RegisterInput): FieldErrors<RegisterInput> {
  const errors: FieldErrors<RegisterInput> = {};
  const name = requiredError(values.name, "Full name");
  if (name) errors.name = name;
  const email = emailError(values.email);
  if (email) errors.email = email;
  const phone = phoneError(values.phone);
  if (phone) errors.phone = phone;
  const password = passwordError(values.password);
  if (password) errors.password = password;
  const confirm = matchError(values.confirmPassword, values.password);
  if (confirm) errors.confirmPassword = confirm;
  if (!values.acceptTerms) errors.acceptTerms = "Please accept the terms to continue.";
  return errors;
}

export function validateForgotPassword(
  values: ForgotPasswordInput,
): FieldErrors<ForgotPasswordInput> {
  const errors: FieldErrors<ForgotPasswordInput> = {};
  const email = emailError(values.email);
  if (email) errors.email = email;
  return errors;
}

export function validateResetPassword(
  values: ResetPasswordInput,
): FieldErrors<ResetPasswordInput> {
  const errors: FieldErrors<ResetPasswordInput> = {};
  const password = passwordError(values.password);
  if (password) errors.password = password;
  const confirm = matchError(values.confirmPassword, values.password);
  if (confirm) errors.confirmPassword = confirm;
  return errors;
}

export function validateResellerRegister(
  values: import("./types").ResellerRegisterInput,
): FieldErrors<import("./types").ResellerRegisterInput> {
  const errors: FieldErrors<import("./types").ResellerRegisterInput> = {};
  const fullName = requiredError(values.fullName, "Full name");
  if (fullName) errors.fullName = fullName;
  const phone = phoneError(values.phone);
  if (phone) errors.phone = phone;
  const password = passwordError(values.password);
  if (password) errors.password = password;
  const confirm = matchError(values.confirmPassword, values.password);
  if (confirm) errors.confirmPassword = confirm;
  const dob = requiredError(values.dateOfBirth, "Date of birth");
  if (dob) errors.dateOfBirth = dob;
  const gender = requiredError(values.gender, "Gender");
  if (gender) errors.gender = gender;
  const district = requiredError(values.district, "District");
  if (district) errors.district = district;
  const address = requiredError(values.address, "Address");
  if (address) errors.address = address;
  return errors;
}
