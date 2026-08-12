export type UserRole = "ADMIN" | "RESELLER" | "CUSTOMER" | "STAFF";

export interface User {
  id: string;
  name: string;
  /**
   * `null` when the customer registered without an email. In that case Better
   * Auth stores an internal sentinel id (`{phone}@phone.bitoron.bd`) in the
   * `User.email` DB column; callers must use `isPhoneEmail(...)` to distinguish a
   * real email from a sentinel and exclude sentinels from any real email sending.
   * This client-side type exposes the logical value (`null`) instead.
   */
  email: string | null;
  role?: UserRole;
  /** Required at registration; optional here for sessions created before it existed. */
  phone?: string;
  emailVerified: boolean;
}

export interface Session {
  user: User;
  /** ISO timestamp of when the session was created. */
  createdAt: string;
  /** Whether the session should persist across browser restarts ("remember me"). */
  persistent: boolean;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface LoginCredentials {
  /** Accepts either a valid Email address or a Bangladeshi Phone number. */
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
  /** Set when registering via "Become a Reseller" — creates a Reseller profile + role. */
  role?: "reseller";
}

export interface ResellerRegisterInput {
  fullName: string;
  phone: string;
  password: string;
  confirmPassword: string;
  dateOfBirth: string;
  gender: string;
  district: string;
  address: string;
  whatsappNumber?: string;
  facebookProfile?: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
  confirmPassword: string;
}

/** For a signed-in user changing their own password (not the forgot-password flow). */
export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

/**
 * For a signed-in user requesting an email change. Submitting this never
 * updates `User.email` directly — it only triggers Better Auth's
 * verification-gated `changeEmail` flow (see `betterAuth.ts`).
 */
export interface ChangeEmailInput {
  newEmail: string;
}

/**
 * Result of an auth operation. `session` is present on successful login /
 * register / verify. Shaped to mirror what Better Auth / NextAuth callbacks
 * return so the mock client can be swapped out without touching the UI.
 */
export type AuthResult =
  | { ok: true; session?: Session }
  | { ok: false; error: string };

/** Map of field name → error message. Empty means valid. */
export type FieldErrors<T> = Partial<Record<keyof T, string>>;
