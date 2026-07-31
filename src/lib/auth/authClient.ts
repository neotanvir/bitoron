import type {
  AuthResult,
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
}
