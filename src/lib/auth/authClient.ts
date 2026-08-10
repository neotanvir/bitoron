import type {
  AuthResult,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginCredentials,
  RegisterInput,
  ResetPasswordInput,
  Session,
} from "./types";

/**
 * The canonical client-side authentication contract. `AuthProvider` talks only to this interface,
 * implemented by `BetterAuthClient`.
 */
export interface AuthClient {
  getSession(): Session | null;
  login(credentials: LoginCredentials): Promise<AuthResult>;
  register(input: RegisterInput): Promise<AuthResult>;
  logout(): Promise<void>;
  requestPasswordReset(input: ForgotPasswordInput): Promise<AuthResult>;
  resetPassword(input: ResetPasswordInput): Promise<AuthResult>;
  verifyEmail(token: string): Promise<AuthResult>;
  /** Changes the signed-in user's own password. Revokes every other session on success. */
  changePassword(input: ChangePasswordInput): Promise<AuthResult>;
}
