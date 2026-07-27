"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createLocalSessionStorage,
  createMockAuthClient,
  type AuthClient,
  type AuthResult,
  type AuthStatus,
  type ForgotPasswordInput,
  type LoginCredentials,
  type RegisterInput,
  type ResetPasswordInput,
  type Session,
  type User,
} from "@/lib/auth";
import { setSessionCookieAction, clearSessionCookieAction } from "@/lib/actions/sessionActions";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  status: AuthStatus;
  login: (credentials: LoginCredentials) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  logout: () => Promise<void>;
  requestPasswordReset: (input: ForgotPasswordInput) => Promise<AuthResult>;
  resetPassword: (input: ResetPasswordInput) => Promise<AuthResult>;
  verifyEmail: (token: string) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * App-wide auth state. All logic lives behind the `AuthClient` interface
 * (`@/lib/auth`), so replacing the mock client with Better Auth / NextAuth is
 * a one-line swap here — no component changes.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [client] = useState<AuthClient>(() =>
    createMockAuthClient(createLocalSessionStorage()),
  );
  const [session, setSession] = useState<Session | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSession(client.getSession());
    setHydrated(true);
  }, [client]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const result = await client.login(credentials);
      if (result.ok && result.session) {
        await setSessionCookieAction();
        setSession(result.session);
      }
      return result;
    },
    [client],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const result = await client.register(input);
      if (result.ok && result.session) {
        await setSessionCookieAction();
        setSession(result.session);
      }
      return result;
    },
    [client],
  );

  const logout = useCallback(async () => {
    await client.logout();
    await clearSessionCookieAction();
    setSession(null);
  }, [client]);

  const requestPasswordReset = useCallback(
    (input: ForgotPasswordInput) => client.requestPasswordReset(input),
    [client],
  );

  const resetPassword = useCallback(
    (input: ResetPasswordInput) => client.resetPassword(input),
    [client],
  );

  const verifyEmail = useCallback(
    async (token: string) => {
      const result = await client.verifyEmail(token);
      if (result.ok && result.session) setSession(result.session);
      return result;
    },
    [client],
  );

  const status: AuthStatus = !hydrated
    ? "loading"
    : session
      ? "authenticated"
      : "unauthenticated";

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      status,
      login,
      register,
      logout,
      requestPasswordReset,
      resetPassword,
      verifyEmail,
    }),
    [session, status, login, register, logout, requestPasswordReset, resetPassword, verifyEmail],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
